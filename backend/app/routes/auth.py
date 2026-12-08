from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
import jwt
from app.database import get_db
from app.models.entities import Provider, Customer, BookingRule
from app.schemas.auth import (
    ProviderRegister, ProviderLogin, CustomerRegister, CustomerLogin, TokenResponse,
    EmailActionRequest, VerifyEmailIn, ResetPasswordIn,
)
from app.security import (
    hash_password, verify_password, create_access_token,
    create_action_token, decode_action_token,
)
from app.services.email import send_verification_email, send_welcome_email, send_password_reset_email

router = APIRouter(prefix="/auth", tags=["Authentication"])

@router.post("/register", response_model=TokenResponse, status_code=201)
def register(payload: ProviderRegister, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    email = str(payload.email).strip().lower()
    if db.scalar(select(Provider).where(Provider.email == email)):
        raise HTTPException(409, "An account with this email already exists.")
    if db.scalar(select(Provider).where(Provider.username == payload.username)):
        raise HTTPException(409, "This username is already taken.")
    provider = Provider(business_name=payload.business_name, username=payload.username, email=email,
        password_hash=hash_password(payload.password), phone=payload.phone, description=payload.description,
        location=payload.location, timezone=payload.timezone, currency=payload.currency.upper())
    db.add(provider)
    db.flush()
    db.add(BookingRule(provider_id=provider.id))
    db.commit()
    db.refresh(provider)
    verify_token = create_action_token(provider.id, "provider", "verify_email", provider.email, expires_minutes=10080)
    background_tasks.add_task(send_verification_email, provider.email, provider.business_name, "provider", verify_token)
    return TokenResponse(access_token=create_access_token(provider.id, "provider"))

@router.post("/login", response_model=TokenResponse)
def login(payload: ProviderLogin, db: Session = Depends(get_db)):
    email = str(payload.email).strip().lower()
    provider = db.scalar(select(Provider).where(Provider.email == email))
    if not provider or not verify_password(payload.password, provider.password_hash):
        raise HTTPException(401, "Incorrect email or password.")
    if not provider.is_active:
        raise HTTPException(403, "This account is inactive.")
    return TokenResponse(access_token=create_access_token(provider.id, "provider"))

@router.post("/customers/register", response_model=TokenResponse, status_code=201)
def register_customer(payload: CustomerRegister, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    email = str(payload.email).strip().lower()
    existing_account = db.scalar(select(Customer).where(Customer.email == email, Customer.password_hash.is_not(None)))
    if existing_account:
        raise HTTPException(409, "A customer account with this email already exists.")
    # Do not let an unverified guest email claim historical guest bookings.
    customer = Customer(first_name=payload.first_name, last_name=payload.last_name, email=email,
                        phone=payload.phone, password_hash=hash_password(payload.password))
    db.add(customer); db.commit(); db.refresh(customer)
    verify_token = create_action_token(customer.id, "customer", "verify_email", email, expires_minutes=10080)
    background_tasks.add_task(send_verification_email, email, f"{customer.first_name} {customer.last_name}", "customer", verify_token)
    return TokenResponse(access_token=create_access_token(customer.id, "customer"))

@router.post("/customers/login", response_model=TokenResponse)
def login_customer(payload: CustomerLogin, db: Session = Depends(get_db)):
    email = str(payload.email).strip().lower()
    customer = db.scalar(select(Customer).where(Customer.email == email, Customer.password_hash.is_not(None)))
    if not customer or not customer.password_hash or not verify_password(payload.password, customer.password_hash):
        raise HTTPException(401, "Incorrect email or password.")
    if not customer.is_active: raise HTTPException(403, "This account is inactive.")
    return TokenResponse(access_token=create_access_token(customer.id, "customer"))

@router.post("/request-verification")
def request_verification(payload: EmailActionRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    email = str(payload.email).strip().lower()
    if payload.role == "provider":
        account = db.scalar(select(Provider).where(Provider.email == email, Provider.is_active.is_(True)))
        if account and not account.email_verified:
            token = create_action_token(account.id, "provider", "verify_email", account.email, expires_minutes=10080)
            background_tasks.add_task(send_verification_email, account.email, account.business_name, "provider", token)
    else:
        account = db.scalar(select(Customer).where(Customer.email == email, Customer.password_hash.is_not(None), Customer.is_active.is_(True)))
        if account and account.email and not account.email_verified:
            token = create_action_token(account.id, "customer", "verify_email", account.email, expires_minutes=10080)
            background_tasks.add_task(send_verification_email, account.email, f"{account.first_name} {account.last_name}", "customer", token)
    return {"message": "If an unverified account exists for that email, a confirmation link has been sent."}

@router.post("/verify-email")
def verify_email(payload: VerifyEmailIn, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    try:
        data = decode_action_token(payload.token, "verify_email")
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise HTTPException(400, "Invalid or expired verification link.")
    if data["role"] == "provider":
        account = db.get(Provider, data["id"])
        if not account or account.email.lower() != data["email"].lower():
            raise HTTPException(400, "Verification link no longer matches this account.")
        was_verified = account.email_verified
        account.email_verified = True
        db.commit()
        if not was_verified:
            background_tasks.add_task(send_welcome_email, account.email, account.business_name, "provider")
        return {"verified": True, "role": "provider", "email": account.email}
    account = db.get(Customer, data["id"])
    if not account or not account.email or account.email.lower() != data["email"].lower():
        raise HTTPException(400, "Verification link no longer matches this account.")
    was_verified = account.email_verified
    account.email_verified = True
    db.commit()
    if not was_verified:
        background_tasks.add_task(send_welcome_email, account.email, f"{account.first_name} {account.last_name}", "customer")
    return {"verified": True, "role": "customer", "email": account.email}

@router.post("/forgot-password")
def forgot_password(payload: EmailActionRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    email = str(payload.email).strip().lower()
    if payload.role == "provider":
        account = db.scalar(select(Provider).where(Provider.email == email, Provider.is_active.is_(True)))
        if account:
            token = create_action_token(
                account.id, "provider", "reset_password", account.email,
                fingerprint=account.password_hash[:12], expires_minutes=1440,
            )
            background_tasks.add_task(send_password_reset_email, account.email, account.business_name, "provider", token)
    else:
        account = db.scalar(select(Customer).where(Customer.email == email, Customer.password_hash.is_not(None), Customer.is_active.is_(True)))
        if account and account.email and account.password_hash:
            token = create_action_token(
                account.id, "customer", "reset_password", account.email,
                fingerprint=account.password_hash[:12], expires_minutes=1440,
            )
            background_tasks.add_task(send_password_reset_email, account.email, f"{account.first_name} {account.last_name}", "customer", token)
    return {"message": "If an account exists for that email, a password reset link has been sent."}

@router.post("/reset-password")
def reset_password(payload: ResetPasswordIn, db: Session = Depends(get_db)):
    try:
        data = decode_action_token(payload.token, "reset_password")
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise HTTPException(400, "Invalid or expired password reset link.")
    if data["role"] == "provider":
        account = db.get(Provider, data["id"])
        if not account or not account.is_active or account.password_hash[:12] != data.get("fp"):
            raise HTTPException(400, "This password reset link has expired or already been used.")
        account.password_hash = hash_password(payload.new_password)
        db.commit()
        return {"reset": True, "role": "provider"}
    account = db.get(Customer, data["id"])
    if not account or not account.is_active or not account.password_hash or account.password_hash[:12] != data.get("fp"):
        raise HTTPException(400, "This password reset link has expired or already been used.")
    account.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"reset": True, "role": "customer"}
