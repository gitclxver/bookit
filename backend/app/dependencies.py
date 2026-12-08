from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.entities import Provider, Customer
from app.security import decode_access_token
import jwt

bearer_scheme = HTTPBearer(auto_error=False)


def _token_payload(credentials):
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        return decode_access_token(credentials.credentials)
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")


def get_current_provider(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme), db: Session = Depends(get_db)) -> Provider:
    payload = _token_payload(credentials)
    if payload["role"] != "provider":
        raise HTTPException(403, "Provider account required")
    provider = db.get(Provider, payload["id"])
    if not provider or not provider.is_active:
        raise HTTPException(401, "Provider account unavailable")
    return provider


def get_current_customer(credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme), db: Session = Depends(get_db)) -> Customer:
    payload = _token_payload(credentials)
    if payload["role"] != "customer":
        raise HTTPException(403, "Customer account required")
    customer = db.get(Customer, payload["id"])
    if not customer or not customer.is_active:
        raise HTTPException(401, "Customer account unavailable")
    return customer
