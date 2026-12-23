from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.entities import Admin, Provider, Customer
from app.security import JWT_SECRET_IS_SAFE, decode_access_token, password_fingerprint
import hmac
import jwt

bearer_scheme = HTTPBearer(auto_error=False)


def _token_payload(credentials):
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        return decode_access_token(credentials.credentials)
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")


def _session_is_current(account, payload) -> bool:
    return bool(account and account.is_active and account.password_hash) and hmac.compare_digest(
        password_fingerprint(account.password_hash), payload["fp"]
    )


def is_owner(credentials: HTTPAuthorizationCredentials | None, provider: Provider) -> bool:
    if credentials is None:
        return False
    try:
        payload = decode_access_token(credentials.credentials)
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        return False
    return payload["role"] == "provider" and payload["id"] == provider.id and _session_is_current(provider, payload)


def get_signed_in_provider(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme), db: Session = Depends(get_db)) -> Provider:
    payload = _token_payload(credentials)
    if payload["role"] != "provider":
        raise HTTPException(403, "Provider account required")
    provider = db.get(Provider, payload["id"])
    if not _session_is_current(provider, payload):
        raise HTTPException(401, "Provider account unavailable")
    return provider


def get_current_provider(provider: Provider = Depends(get_signed_in_provider)) -> Provider:
    if provider.awaiting_verification:
        raise HTTPException(403, "Confirm your email address to continue.")
    return provider


def get_signed_in_customer(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme), db: Session = Depends(get_db)) -> Customer:
    payload = _token_payload(credentials)
    if payload["role"] != "customer":
        raise HTTPException(403, "Customer account required")
    customer = db.get(Customer, payload["id"])
    if not _session_is_current(customer, payload):
        raise HTTPException(401, "Customer account unavailable")
    return customer


def get_current_customer(customer: Customer = Depends(get_signed_in_customer)) -> Customer:
    if customer.awaiting_verification:
        raise HTTPException(403, "Confirm your email address to continue.")
    return customer


def get_current_admin(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme), db: Session = Depends(get_db)) -> Admin:
    payload = _token_payload(credentials)
    if payload["role"] != "admin":
        raise HTTPException(403, "Admin account required")
    if not JWT_SECRET_IS_SAFE:
        raise HTTPException(503, "Set a strong JWT_SECRET_KEY before using the admin area.")
    admin = db.get(Admin, payload["id"])
    if not _session_is_current(admin, payload):
        raise HTTPException(401, "Admin account unavailable")
    return admin


def get_super_admin(admin: Admin = Depends(get_current_admin)) -> Admin:
    if not admin.is_super:
        raise HTTPException(403, "Super admin access required")
    return admin
