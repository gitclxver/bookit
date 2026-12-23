from typing import Literal
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_admin, get_super_admin
from app.models.entities import Admin, Booking, Customer, Provider
from app.schemas.admin import (
    AdminBookingPage, AdminCreate, AdminLogin, AdminOut, AdminUserPage, SetPasswordIn,
)
from app.schemas.auth import TokenResponse
from app.security import (
    JWT_SECRET_IS_SAFE, create_access_token, create_action_token, hash_password,
    password_fingerprint, verify_login,
)
from app.rate_limit import check_login, limiter, login_rules
from app.services.email import send_password_reset_email
from app.services.records import audit, notify

router = APIRouter(tags=["Admin"])

UserRole = Literal["provider", "customer"]
AccountRole = Literal["provider", "customer", "admin"]
MODELS = {"provider": Provider, "customer": Customer, "admin": Admin}


def _find_account(db: Session, role: str, account_id: int):
    account = db.get(MODELS[role], account_id)
    if not account or not account.password_hash:
        raise HTTPException(404, "Account not found.")
    return account


@router.post("/auth/admin/login", response_model=TokenResponse)
def admin_login(payload: AdminLogin, request: Request, db: Session = Depends(get_db)):
    if not JWT_SECRET_IS_SAFE:
        raise HTTPException(503, "Set a strong JWT_SECRET_KEY before using the admin area.")
    email = str(payload.email).strip().lower()
    attempts = login_rules(request, "admin", email)
    check_login(attempts)
    admin = db.scalar(select(Admin).where(Admin.email == email))
    valid = verify_login(payload.password, admin.password_hash if admin else None)
    if not valid or not admin.is_active:
        limiter.record(*attempts)
        audit(db, "admin", admin.id if admin else None, "ADMIN_LOGIN_FAILED", "admin", admin.id if admin else None)
        db.commit()
        raise HTTPException(401, "Incorrect email or password.")
    audit(db, "admin", admin.id, "ADMIN_LOGIN", "admin", admin.id)
    db.commit()
    return TokenResponse(access_token=create_access_token(admin.id, "admin", admin.password_hash))


@router.get("/admin/me", response_model=AdminOut)
def admin_me(admin: Admin = Depends(get_current_admin)):
    return admin


@router.get("/admin/users", response_model=AdminUserPage)
def list_users(
    role: UserRole = "provider",
    q: str = Query(default="", max_length=120),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    model = MODELS[role]
    if role == "provider":
        searchable = (Provider.business_name, Provider.username, Provider.email)
    else:
        searchable = (Customer.first_name + " " + Customer.last_name, Customer.email)
    query = select(model).where(model.password_hash.is_not(None))
    term = q.strip().lower()
    if term:
        query = query.where(or_(*(func.lower(column).contains(term, autoescape=True) for column in searchable)))

    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(query.order_by(model.created_at.desc(), model.id.desc()).limit(limit).offset(offset)).all()
    items = [
        {
            "id": row.id,
            "name": row.business_name if role == "provider" else f"{row.first_name} {row.last_name}".strip(),
            "username": row.username if role == "provider" else None,
            "email": row.email,
            "phone": row.phone,
            "email_verified": row.email_verified,
            "is_active": row.is_active,
            "created_at": row.created_at,
        }
        for row in rows
    ]
    return {"items": items, "total": total}


@router.post("/admin/users/{role}/{account_id}/password")
def set_password(
    role: AccountRole,
    account_id: int,
    payload: SetPasswordIn,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_super_admin),
):
    account = _find_account(db, role, account_id)
    if role == "admin" and len(payload.password) < 12:
        raise HTTPException(422, "Admin passwords need at least 12 characters.")
    account.password_hash = hash_password(payload.password)
    audit(db, "admin", admin.id, "PASSWORD_SET", role, account.id)
    if role != "admin":
        notify(db, role, account.id, "Password changed", "An administrator set a new password for your account.", "ACCOUNT")
    db.commit()
    return {"updated": True}


@router.post("/admin/users/{role}/{account_id}/reset-link")
def send_reset_link(
    role: UserRole,
    account_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_super_admin),
):
    account = _find_account(db, role, account_id)
    if not account.email or not account.is_active:
        raise HTTPException(409, "This account cannot receive a reset link.")
    token = create_action_token(
        account.id, role, "reset_password", account.email,
        fingerprint=password_fingerprint(account.password_hash), expires_minutes=1440,
    )
    name = account.business_name if role == "provider" else f"{account.first_name} {account.last_name}"
    audit(db, "admin", admin.id, "PASSWORD_RESET_LINK_SENT", role, account.id)
    db.commit()
    background_tasks.add_task(send_password_reset_email, account.email, name, role, token)
    return {"message": "Reset link sent."}


@router.get("/admin/admins", response_model=list[AdminOut])
def list_admins(db: Session = Depends(get_db), admin: Admin = Depends(get_super_admin)):
    return db.scalars(select(Admin).order_by(Admin.created_at, Admin.id)).all()


@router.post("/admin/admins", response_model=AdminOut, status_code=201)
def create_admin(payload: AdminCreate, db: Session = Depends(get_db), admin: Admin = Depends(get_super_admin)):
    email = str(payload.email).strip().lower()
    if db.scalar(select(Admin).where(Admin.email == email)):
        raise HTTPException(409, "An admin with this email already exists.")
    created = Admin(
        name=payload.name.strip(), email=email,
        password_hash=hash_password(payload.password), is_super=payload.is_super,
    )
    db.add(created)
    db.flush()
    audit(db, "admin", admin.id, "ADMIN_CREATED", "admin", created.id, {"is_super": created.is_super})
    db.commit()
    db.refresh(created)
    return created


@router.get("/admin/bookings", response_model=AdminBookingPage)
def list_bookings(
    q: str = Query(default="", max_length=120),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    customer_name = Customer.first_name + " " + Customer.last_name
    query = (
        select(
            Booking.id, Provider.business_name.label("provider_name"),
            customer_name.label("customer_name"), Booking.service_name, Booking.date,
            Booking.start_time, Booking.duration_minutes, Booking.currency,
            Booking.total_price, Booking.status, Booking.payment_status, Booking.created_at,
        )
        .join(Provider, Booking.provider_id == Provider.id)
        .join(Customer, Booking.customer_id == Customer.id)
    )
    term = q.strip().lower()
    if term:
        columns = (Provider.business_name, customer_name, Booking.service_name)
        query = query.where(or_(*(func.lower(column).contains(term, autoescape=True) for column in columns)))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.execute(query.order_by(Booking.created_at.desc(), Booking.id.desc()).limit(limit).offset(offset)).mappings().all()
    return {"items": rows, "total": total}
