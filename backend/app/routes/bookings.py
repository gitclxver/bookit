from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Header
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_provider, get_current_customer
from app.models.entities import Provider, Booking, Customer
from app.schemas.booking import BookingCreate, CustomerBookingCreate, BookingOut, BookingStatusUpdate, BookingTrackOut
from app.services.booking_service import create_booking
from app.services.email import (
    build_google_calendar_url,
    build_ics_content,
    send_booking_status_email,
    send_new_booking_emails,
)
from app.services.records import audit, notify

router = APIRouter(tags=["Bookings"])


def _queue_new_booking_emails(background_tasks: BackgroundTasks, db: Session, booking: Booking, provider: Provider):
    customer = db.get(Customer, booking.customer_id)
    if not customer:
        return
    ics_content = build_ics_content(booking, provider)
    google_url = build_google_calendar_url(booking, provider)
    background_tasks.add_task(
        send_new_booking_emails,
        to_client_email=customer.email,
        client_name=f"{customer.first_name} {customer.last_name}".strip(),
        client_phone=customer.phone,
        provider_email=provider.email,
        provider_name=provider.business_name,
        provider_username=provider.username,
        provider_timezone=provider.timezone,
        provider_location=provider.location,
        booking_reference=booking.reference,
        service_name=booking.service_name,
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


@router.post("/public/providers/{username}/bookings", response_model=BookingOut, status_code=201)
def public_create_booking(username: str, payload: BookingCreate, background_tasks: BackgroundTasks, idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"), db: Session = Depends(get_db)):
    provider = db.scalar(select(Provider).where(Provider.username == username, Provider.is_active.is_(True)))
    if not provider: raise HTTPException(404, "Provider not found.")
    booking = create_booking(db, provider, payload, idempotency_key=idempotency_key)
    _queue_new_booking_emails(background_tasks, db, booking, provider)
    return booking

@router.post("/customer/providers/{username}/bookings", response_model=BookingOut, status_code=201)
def customer_create_booking(username: str, payload: CustomerBookingCreate, background_tasks: BackgroundTasks, idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"), db: Session = Depends(get_db), customer: Customer = Depends(get_current_customer)):
    provider = db.scalar(select(Provider).where(Provider.username == username, Provider.is_active.is_(True)))
    if not provider: raise HTTPException(404, "Provider not found.")
    # Authenticated customer identity is used instead of trusting contact fields in the request.
    guest_compatible_payload = BookingCreate(service_id=payload.service_id, first_name=customer.first_name, last_name=customer.last_name, email=customer.email, phone=customer.phone, appointment_date=payload.appointment_date, start_time=payload.start_time, duration_minutes=payload.duration_minutes, notes=payload.notes)
    booking = create_booking(db, provider, guest_compatible_payload, idempotency_key=idempotency_key, customer_override=customer)
    _queue_new_booking_emails(background_tasks, db, booking, provider)
    return booking

@router.get("/bookings", response_model=list[BookingOut])
def provider_bookings(db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    return db.scalars(select(Booking).where(Booking.provider_id == provider.id).order_by(Booking.date, Booking.start_time)).all()

@router.patch("/bookings/{booking_id}/status", response_model=BookingOut)
def update_booking_status(booking_id: int, payload: BookingStatusUpdate, background_tasks: BackgroundTasks, db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.provider_id == provider.id).with_for_update())
    if not booking: raise HTTPException(404, "Booking not found.")
    transitions = {"PENDING_PAYMENT": {"REJECTED", "CANCELLED"}, "PENDING_CONFIRMATION": {"CONFIRMED", "REJECTED", "CANCELLED"}, "CONFIRMED": {"COMPLETED", "CANCELLED"}}
    new_status = payload.status
    if new_status not in transitions.get(booking.status, set()): raise HTTPException(409, f"Cannot transition booking from {booking.status} to {new_status}.")
    if new_status == "CONFIRMED" and booking.deposit_required > 0 and booking.payment_status not in {"DEPOSIT_PAID", "PARTIALLY_PAID", "PAID"}:
        raise HTTPException(400, "Verify the required deposit before confirming this booking.")
    booking.status = new_status
    audit(db, "provider", provider.id, "BOOKING_STATUS_CHANGED", "booking", booking.id, {"status": new_status})
    notify(db, "customer", booking.customer_id, "Booking status updated", f"Your booking {booking.reference} is now {new_status.lower().replace('_', ' ')}.", "BOOKING")
    customer = db.get(Customer, booking.customer_id)
    db.commit(); db.refresh(booking)
    if customer and customer.email:
        background_tasks.add_task(
            send_booking_status_email,
            to_email=customer.email,
            recipient_name=f"{customer.first_name} {customer.last_name}".strip(),
            provider_name=provider.business_name,
            booking_reference=booking.reference,
            service_name=booking.service_name,
            booking_date=booking.date.isoformat(),
            start_time=booking.start_time.strftime("%H:%M"),
            status_headline=f"Booking {new_status.title()}",
            status_message=f"Your booking {booking.reference} for {booking.service_name} is now {new_status.lower().replace('_', ' ')}.",
            booking_status=booking.status,
            payment_status=booking.payment_status,
        )
    return booking

@router.get("/public/bookings/{reference}", response_model=BookingTrackOut)
def track_booking(reference: str, db: Session = Depends(get_db)):
    booking = db.scalar(select(Booking).where(Booking.reference == reference))
    if not booking: raise HTTPException(404, "Booking not found.")
    provider = db.get(Provider, booking.provider_id)
    return BookingTrackOut(reference=booking.reference, provider_name=provider.business_name,
        provider_username=provider.username, service_name=booking.service_name,
        date=booking.date, start_time=booking.start_time, duration_minutes=booking.duration_minutes, currency=booking.currency,
        total_price=booking.total_price, deposit_required=booking.deposit_required, status=booking.status,
        payment_status=booking.payment_status, expires_at=booking.expires_at)

@router.get("/customers/me/bookings", response_model=list[BookingOut])
def customer_bookings(db: Session = Depends(get_db), customer: Customer = Depends(get_current_customer)):
    return db.scalars(select(Booking).where(Booking.customer_id == customer.id).order_by(Booking.date.desc(), Booking.start_time)).all()
