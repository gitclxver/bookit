from datetime import datetime, timedelta, timezone
import jwt
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Header, Request
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload
from app.database import get_db
from app.dependencies import BookingViewer, bearer_scheme, is_owner, get_current_provider, get_current_customer, get_signed_in_customer
from app.models.entities import Provider, Booking, Customer
from app.schemas.auth import CustomerUpdate, CustomerOut, CustomerUpdated, VerifyEmailIn
from app.schemas.booking import BookingAccessIn, BookingCreate, BookingCreatedOut, BookingEmailIn, CustomerBookingCreate, CustomerBookingOut, BookingOut, ProviderBookingOut, BookingStatusUpdate, BookingTrackOut
from app.rate_limit import access_rules, check_access, check_email_allowed, email_allowed, limiter
from app.security import create_access_token, create_action_token, decode_action_token, hash_password, verify_password
from app.services.booking_service import create_booking
from app.services.customers import booking_email, contact_matches, owned_customer_ids
from app.services.email import (
    build_google_calendar_url,
    build_ics_content,
    send_booking_email_confirmation,
    send_booking_status_email,
    send_new_booking_emails,
    send_verification_email,
    skips_verification,
)
from app.services.records import audit, notify

router = APIRouter(tags=["Bookings"])


MAX_CONFIRMATION_EMAILS = 5
CONFIRMATION_COOLDOWN = timedelta(seconds=60)


def _already_confirmed(db: Session, email: str) -> bool:
    email = email.lower()
    return bool(
        db.scalar(select(Booking.id).where(func.lower(Booking.contact_email) == email, Booking.contact_email_verified.is_(True)).limit(1))
        or db.scalar(select(Customer.id).where(func.lower(Customer.email) == email, Customer.password_hash.is_not(None), Customer.email_verified.is_(True)).limit(1))
    )


def _start_email_confirmation(background_tasks: BackgroundTasks, db: Session, booking: Booking, provider: Provider, explicit: bool = False):
    email = booking.contact_email
    if skips_verification(email) or _already_confirmed(db, email):
        booking.contact_email_verified = True
        db.commit()
        return
    if not email_allowed("booking", email):
        if explicit: raise HTTPException(429, "We have sent several emails to this address already. Check your spam folder, or try again in an hour.")
        return
    booking.contact_email_sends += 1
    booking.contact_email_sent_at = datetime.now(timezone.utc)
    db.commit()
    token = create_action_token(booking.id, "guest", "verify_booking_email", email, expires_minutes=10080)
    background_tasks.add_task(
        send_booking_email_confirmation,
        to_email=email,
        recipient_name=booking.customer_name,
        provider_name=provider.business_name,
        booking_reference=booking.reference,
        service_name=booking.email_title,
        booking_date=booking.date.isoformat(),
        start_time=booking.start_time.strftime("%H:%M"),
        token=token,
    )


def _mask_email(email: str) -> str:
    name, _, domain = email.partition("@")
    return f"{name[0]}***@{domain}"


def _access_token(booking: Booking) -> str:
    return create_action_token(booking.series_id or booking.id, "guest", "booking_access", "", expires_minutes=720)


def _track_out(booking: Booking, with_access: bool = False) -> BookingTrackOut:
    contact = booking.series or booking
    if booking.customer.password_hash:
        state = "account"
    elif not contact.contact_email:
        state = "missing"
    else:
        state = "confirmed" if contact.contact_email_verified else "pending"
    guest_email = contact.contact_email if state in {"pending", "confirmed"} else None
    return BookingTrackOut(
        reference=booking.reference, provider_name=booking.provider_name,
        provider_username=booking.provider_username, service_name=booking.service_name,
        date=booking.date, start_time=booking.start_time, duration_minutes=booking.duration_minutes,
        currency=booking.currency, total_price=booking.total_price,
        deposit_required=booking.deposit_required, status=booking.status,
        payment_status=booking.payment_status, expires_at=booking.expires_at,
        email_state=state, email_hint=_mask_email(guest_email) if guest_email else None,
        people=booking.people, discount_name=booking.discount_name, discount_amount=booking.discount_amount,
        series_reference=booking.series_reference,
        sessions=[booking, *booking.sessions] if booking.sessions else [],
        pay_in_cash=booking.pay_in_cash, calendar_key=booking.calendar_key,
        access_token=_access_token(booking) if with_access else None,
    )


def _status_email(background_tasks: BackgroundTasks, booking: Booking, recipient: str):
    status = booking.status.lower().replace("_", " ")
    background_tasks.add_task(
        send_booking_status_email,
        to_email=recipient,
        recipient_name=booking.customer_name,
        provider_name=booking.provider_name,
        booking_reference=booking.reference,
        service_name=booking.email_title,
        booking_date=booking.date.isoformat(),
        start_time=booking.start_time.strftime("%H:%M"),
        status_headline=f"Booking {booking.status.replace('_', ' ').title()}",
        status_message=f"Your booking {booking.reference} for {booking.service_name} is now {status}.",
        booking_status=booking.status,
        payment_status=booking.payment_status,
    )


def _queue_new_booking_emails(background_tasks: BackgroundTasks, db: Session, booking: Booking, provider: Provider):
    customer = db.get(Customer, booking.customer_id)
    if not customer:
        return
    if booking.contact_email and booking.contact_email_sends == 0:
        _start_email_confirmation(background_tasks, db, booking, provider)
    ics_content = build_ics_content(booking, provider)
    google_url = build_google_calendar_url(booking, provider)
    background_tasks.add_task(
        send_new_booking_emails,
        to_client_email=booking_email(booking, customer),
        client_name=f"{customer.first_name} {customer.last_name}".strip(),
        client_phone=customer.phone,
        provider_email=provider.email,
        provider_name=provider.business_name,
        provider_username=provider.username,
        provider_timezone=provider.timezone,
        provider_location=provider.location,
        booking_reference=booking.reference,
        service_name=booking.email_title,
        booking_date=booking.date.isoformat(),
        start_time=booking.start_time.strftime("%H:%M"),
        duration_minutes=booking.duration_minutes,
        currency=booking.currency,
        total_price=str(booking.total_price),
        deposit_required=str(booking.deposit_required),
        booking_status=booking.status,
        expires_at=booking.expires_at.isoformat() if booking.expires_at else None,
        ics_content=ics_content,
        google_calendar_url=google_url,
    )


@router.post("/public/providers/{username}/bookings", response_model=BookingCreatedOut, status_code=201)
def public_create_booking(username: str, payload: BookingCreate, background_tasks: BackgroundTasks, idempotency_key: str | None = Header(default=None, alias="Idempotency-Key", max_length=100), credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme), db: Session = Depends(get_db)):
    provider = db.scalar(select(Provider).where(Provider.username == username, Provider.is_active.is_(True)))
    if not provider: raise HTTPException(404, "Provider not found.")
    owner = is_owner(credentials, provider)
    if not owner and not payload.email and len([c for c in payload.phone or "" if c.isdigit()]) < 8:
        raise HTTPException(422, "Enter your email or a full phone number. You need it to open this booking later.")
    booking = create_booking(db, provider, payload, idempotency_key=idempotency_key, any_duration=owner)
    _queue_new_booking_emails(background_tasks, db, booking, provider)
    created = BookingCreatedOut.model_validate(booking)
    if not owner: created.access_token = _access_token(booking)
    return created

@router.post("/customer/providers/{username}/bookings", response_model=BookingOut, status_code=201)
def customer_create_booking(username: str, payload: CustomerBookingCreate, background_tasks: BackgroundTasks, idempotency_key: str | None = Header(default=None, alias="Idempotency-Key", max_length=100), db: Session = Depends(get_db), customer: Customer = Depends(get_current_customer)):
    provider = db.scalar(select(Provider).where(Provider.username == username, Provider.is_active.is_(True)))
    if not provider: raise HTTPException(404, "Provider not found.")
    # Authenticated customer identity is used instead of trusting contact fields in the request.
    guest_compatible_payload = BookingCreate.model_construct(service_id=payload.service_id, first_name=customer.first_name, last_name=customer.last_name, email=customer.email, phone=customer.phone, appointment_date=payload.appointment_date, start_time=payload.start_time, duration_minutes=payload.duration_minutes, notes=payload.notes, people=payload.people, extra_dates=payload.extra_dates)
    booking = create_booking(db, provider, guest_compatible_payload, idempotency_key=idempotency_key, customer_override=customer)
    _queue_new_booking_emails(background_tasks, db, booking, provider)
    return booking

@router.get("/bookings", response_model=list[ProviderBookingOut])
def provider_bookings(db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    return db.scalars(select(Booking).options(joinedload(Booking.customer), selectinload(Booking.payments)).where(Booking.provider_id == provider.id).order_by(Booking.date, Booking.start_time)).all()

@router.patch("/bookings/{booking_id}/status", response_model=BookingOut)
def update_booking_status(booking_id: int, payload: BookingStatusUpdate, background_tasks: BackgroundTasks, db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.provider_id == provider.id).with_for_update())
    if not booking: raise HTTPException(404, "Booking not found.")
    transitions = {"PENDING_PAYMENT": {"REJECTED", "CANCELLED"}, "PENDING_CONFIRMATION": {"CONFIRMED", "REJECTED", "CANCELLED"}, "CONFIRMED": {"COMPLETED", "CANCELLED"}}
    new_status = payload.status
    if booking.series_id and new_status in {"CONFIRMED", "REJECTED"}: booking = booking.series
    if new_status not in transitions.get(booking.status, set()): raise HTTPException(409, f"Cannot transition booking from {booking.status} to {new_status}.")
    if new_status == "CONFIRMED" and booking.deposit_required > 0 and not booking.pay_in_cash and booking.payment_status not in {"DEPOSIT_PAID", "PARTIALLY_PAID", "PAID"}:
        raise HTTPException(400, "Verify the required deposit before confirming this booking.")
    booking.status = new_status
    booking.sync_sessions()
    audit(db, "provider", provider.id, "BOOKING_STATUS_CHANGED", "booking", booking.id, {"status": new_status})
    notify(db, "customer", booking.customer_id, "Booking status updated", f"Your booking {booking.reference} is now {new_status.lower().replace('_', ' ')}.", "BOOKING")
    customer = db.get(Customer, booking.customer_id)
    db.commit(); db.refresh(booking)
    recipient = booking_email(booking, customer)
    if customer and recipient:
        background_tasks.add_task(
            send_booking_status_email,
            to_email=recipient,
            recipient_name=f"{customer.first_name} {customer.last_name}".strip(),
            provider_name=provider.business_name,
            booking_reference=booking.reference,
            service_name=booking.email_title,
            booking_date=booking.date.isoformat(),
            start_time=booking.start_time.strftime("%H:%M"),
            status_headline=f"Booking {new_status.title()}",
            status_message=f"Your booking {booking.reference} for {booking.service_name} is now {new_status.lower().replace('_', ' ')}.",
            booking_status=booking.status,
            payment_status=booking.payment_status,
        )
    return booking

@router.get("/public/bookings/{reference}", response_model=BookingTrackOut)
def track_booking(reference: str, db: Session = Depends(get_db), viewer: BookingViewer = Depends()):
    return _track_out(viewer.require(db.scalar(select(Booking).where(Booking.reference == reference))))

@router.post("/public/bookings/{reference}/access", response_model=BookingTrackOut)
def open_booking(reference: str, payload: BookingAccessIn, request: Request, db: Session = Depends(get_db), viewer: BookingViewer = Depends()):
    viewer.refuse_staff()
    rules = access_rules(request, reference)
    check_access(rules)
    booking = db.scalar(select(Booking).where(Booking.reference == reference))
    if not booking or not contact_matches(booking, payload.contact):
        limiter.record(*rules)
        raise HTTPException(403, "Those details don't match a booking. Check the reference, and use the email or phone number the booking was made with.")
    return _track_out(booking, with_access=True)

@router.post("/public/bookings/{reference}/email", response_model=BookingTrackOut)
def set_booking_email(reference: str, payload: BookingEmailIn, background_tasks: BackgroundTasks, db: Session = Depends(get_db), viewer: BookingViewer = Depends()):
    booking = viewer.require(db.scalar(select(Booking).where(Booking.reference == reference).with_for_update()))
    booking = booking.series or booking
    if booking.customer.password_hash: raise HTTPException(409, "This booking uses the email on the customer's account.")
    if booking.contact_email_verified: raise HTTPException(409, "The email for this booking is already confirmed.")
    if booking.status not in {"PENDING_PAYMENT", "PENDING_CONFIRMATION", "CONFIRMED"}: raise HTTPException(409, "This booking is no longer active.")
    email = str(payload.email).strip().lower() if payload.email else booking.contact_email
    if not email: raise HTTPException(422, "Enter an email address.")
    if booking.contact_email_sends >= MAX_CONFIRMATION_EMAILS:
        raise HTTPException(429, "Too many confirmation emails were sent for this booking. Contact the provider instead.")
    sent_at = booking.contact_email_sent_at
    if sent_at and not sent_at.tzinfo: sent_at = sent_at.replace(tzinfo=timezone.utc)
    same_address = email == (booking.contact_email or "").lower()
    if same_address and sent_at and datetime.now(timezone.utc) - sent_at < CONFIRMATION_COOLDOWN:
        raise HTTPException(429, "We just sent a link. Wait a minute before asking for another.")
    booking.contact_email = email
    _start_email_confirmation(background_tasks, db, booking, booking.provider, explicit=True)
    db.refresh(booking)
    return _track_out(booking)

@router.post("/public/booking-email/verify", response_model=BookingTrackOut)
def verify_booking_email(payload: VerifyEmailIn, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    try:
        data = decode_action_token(payload.token, "verify_booking_email")
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise HTTPException(400, "Invalid or expired confirmation link.")
    booking = db.scalar(select(Booking).where(Booking.id == data["id"]).with_for_update())
    if not booking or (booking.contact_email or "").lower() != data["email"].lower():
        raise HTTPException(400, "This link no longer matches the booking.")
    if not booking.contact_email_verified:
        booking.contact_email_verified = True
        db.commit(); db.refresh(booking)
        if booking.status in {"CONFIRMED", "CANCELLED", "REJECTED"}:
            _status_email(background_tasks, booking, booking.contact_email)
    return _track_out(booking, with_access=True)

@router.get("/customers/me", response_model=CustomerOut)
def get_my_customer_profile(customer: Customer = Depends(get_signed_in_customer)):
    return customer

@router.patch("/customers/me", response_model=CustomerUpdated)
def update_my_customer_profile(payload: CustomerUpdate, background_tasks: BackgroundTasks, db: Session = Depends(get_db), customer: Customer = Depends(get_signed_in_customer)):
    updates = payload.model_dump(exclude_unset=True)
    current_password = updates.pop("current_password", "")
    new_password = updates.pop("new_password", None)
    email = str(updates.pop("email", customer.email)).strip().lower()
    email_changed = email != (customer.email or "").lower()

    if customer.awaiting_verification and (updates or new_password):
        raise HTTPException(403, "Confirm your email address to continue.")
    if new_password or (email_changed and not customer.awaiting_verification):
        if not verify_password(current_password, customer.password_hash):
            raise HTTPException(400, "Your current password is incorrect.")
    if email_changed:
        taken = db.scalar(select(Customer).where(Customer.email == email, Customer.password_hash.is_not(None), Customer.id != customer.id))
        if taken: raise HTTPException(409, "A customer account with this email already exists.")
        check_email_allowed(f"change-{customer.id}", "customer")
        customer.email = email
        customer.email_verified = skips_verification(email)
        if customer.email_verified: customer.awaiting_verification = False
    if new_password:
        customer.password_hash = hash_password(new_password)
    for key, value in updates.items():
        setattr(customer, key, value or None)
    db.commit(); db.refresh(customer)
    if email_changed and not customer.email_verified:
        token = create_action_token(customer.id, "customer", "verify_email", email, expires_minutes=10080)
        background_tasks.add_task(send_verification_email, email, f"{customer.first_name} {customer.last_name}", "customer", token)
    result = CustomerUpdated.model_validate(customer)
    if new_password:
        result.access_token = create_access_token(customer.id, "customer", customer.password_hash)
    return result

@router.get("/customers/me/bookings", response_model=list[CustomerBookingOut])
def customer_bookings(db: Session = Depends(get_db), customer: Customer = Depends(get_current_customer)):
    return db.scalars(select(Booking).options(joinedload(Booking.provider)).where(Booking.customer_id.in_(owned_customer_ids(customer))).order_by(Booking.date.desc(), Booking.start_time)).all()
