from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_signed_in_provider
from app.models.entities import Provider
from app.schemas.provider import ProviderCard, ProviderOut, ProviderPage, ProviderUpdate
from app.security import create_action_token, verify_password
from app.rate_limit import check_email_allowed
from app.services.email import send_verification_email

router = APIRouter(tags=["Providers"])


@router.get("/providers/me", response_model=ProviderOut)
def get_my_profile(provider: Provider = Depends(get_signed_in_provider)):
    return provider


@router.patch("/providers/me", response_model=ProviderOut)
def update_my_profile(
    payload: ProviderUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_signed_in_provider),
):
    updates = payload.model_dump(exclude_unset=True)
    current_password = updates.pop("current_password", None) or ""

    if provider.awaiting_verification and set(updates) - {"email"}:
        raise HTTPException(403, "Confirm your email address to continue.")

    if "username" in updates and updates["username"] is not None:
        new_username = updates["username"]
        if new_username != provider.username:
            taken = db.scalar(
                select(Provider).where(
                    Provider.username == new_username, Provider.id != provider.id
                )
            )
            if taken:
                raise HTTPException(409, "This username is already taken.")

    email_changed = False
    if "email" in updates and updates["email"] is not None:
        new_email = str(updates["email"]).strip().lower()
        updates["email"] = new_email
        if new_email != provider.email.lower():
            taken_email = db.scalar(
                select(Provider).where(
                    Provider.email == new_email, Provider.id != provider.id
                )
            )
            if taken_email:
                raise HTTPException(409, "An account with this email already exists.")
            if not provider.awaiting_verification and not verify_password(current_password, provider.password_hash):
                raise HTTPException(400, "Your current password is incorrect.")
            check_email_allowed(f"change-{provider.id}", "provider")
            email_changed = True

    if "currency" in updates and updates["currency"] is not None:
        updates["currency"] = updates["currency"].upper()

    for key, value in updates.items():
        setattr(provider, key, value)

    if email_changed:
        provider.email_verified = False

    db.commit()
    db.refresh(provider)

    if email_changed:
        token = create_action_token(
            provider.id,
            "provider",
            "verify_email",
            provider.email,
            expires_minutes=10080,
        )
        background_tasks.add_task(
            send_verification_email,
            provider.email,
            provider.business_name,
            "provider",
            token,
        )

    return provider


@router.get("/public/providers", response_model=ProviderPage)
def list_public_providers(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = select(Provider).where(Provider.is_active.is_(True))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    items = db.scalars(
        query.order_by(func.lower(Provider.business_name), Provider.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return {"items": items, "total": total}


@router.get("/public/providers/{username}")
def get_public_provider(username: str, db: Session = Depends(get_db)):
    provider = (
        db.query(Provider)
        .filter(Provider.username == username, Provider.is_active.is_(True))
        .first()
    )
    if not provider:
        raise HTTPException(404, "Provider not found.")

    rules = provider.rules

    # Explicit None-safe serialisation — matches the DB row 1:1 and includes
    # the two fields added with the fixed-deposit feature.
    booking_rules = (
        {
            "deposit_type": rules.deposit_type,
            "deposit_percent": rules.deposit_percent,
            "deposit_amount": rules.deposit_amount,
            "min_notice_hours": rules.min_notice_hours,
            "max_advance_days": rules.max_advance_days,
            "payment_window_minutes": rules.payment_window_minutes,
            "cancellation_notice_hours": rules.cancellation_notice_hours,
        }
        if rules
        else None
    )

    return {
        "business_name": provider.business_name,
        "username": provider.username,
        "description": provider.description,
        "location": provider.location,
        "maps_url": provider.maps_url,
        "currency": provider.currency,
        "timezone": provider.timezone,
        "booking_rules": booking_rules,
    }