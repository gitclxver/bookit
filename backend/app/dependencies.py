from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.entities import Admin, Booking, Provider, Customer
from app.security import JWT_SECRET_IS_SAFE, decode_access_token, decode_action_token, password_fingerprint
from app.services.customers import owns_booking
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


class BookingViewer:
    def __init__(
        self,
        credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
        access: str | None = Header(default=None, alias="X-Booking-Access", max_length=2000),
        db: Session = Depends(get_db),
    ):
        self.db = db
        self.session = None
        self.booking_id = None
        if credentials:
            try:
                self.session = decode_access_token(credentials.credentials)
            except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
                pass
        if access:
            try:
                self.booking_id = int(decode_action_token(access, "booking_access")["id"])
            except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
                pass

    def refuse_staff(self) -> None:
        if self.session and self.session["role"] != "customer":
            raise HTTPException(403, "Only the customer who made this booking can open it.")

    def require(self, booking: Booking | None) -> Booking:
        self.refuse_staff()
        if booking:
            if self.booking_id == (booking.series_id or booking.id):
                return booking
            if self.session:
                customer = self.db.get(Customer, self.session["id"])
                if _session_is_current(customer, self.session) and not customer.awaiting_verification and owns_booking(self.db, customer, booking):
                    return booking
        raise HTTPException(403, "Enter the email or phone number used for this booking to open it.")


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
