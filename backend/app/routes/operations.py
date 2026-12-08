from datetime import datetime, timezone, timedelta
from decimal import Decimal
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Header
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_provider, get_current_customer
from app.models.entities import Provider, Customer, Booking, Payment, PaymentMethod
from app.schemas.operations import RescheduleBookingIn, CancelBookingIn, RefundIn
from app.services.booking_service import check_slot
from app.services.email import send_booking_status_email
from app.services.records import audit, notify

router = APIRouter(tags=["Booking operations"])

@router.post("/bookings/{booking_id}/reschedule")
def provider_reschedule(booking_id: int, payload: RescheduleBookingIn, background_tasks: BackgroundTasks, db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.provider_id == provider.id).with_for_update())
    if not booking: raise HTTPException(404, "Booking not found")
    if booking.status not in {"PENDING_CONFIRMATION", "CONFIRMED"}: raise HTTPException(409, "This booking cannot be rescheduled")
    check_slot(db, provider, payload.appointment_date, payload.start_time, booking.duration_minutes, exclude_booking_id=booking.id)
    old_date, old_time = booking.date, booking.start_time
    booking.date, booking.start_time = payload.appointment_date, payload.start_time
    audit(db, "provider", provider.id, "BOOKING_RESCHEDULED", "booking", booking.id, {"from": [old_date, old_time], "to": [booking.date, booking.start_time]})
    notify(db, "customer", booking.customer_id, "Booking rescheduled", f"Your booking {booking.reference} has a new appointment time.", "BOOKING")
    customer = db.get(Customer, booking.customer_id)
    db.commit()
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
            status_headline="Booking Rescheduled",
            status_message=f"Your booking {booking.reference} was rescheduled to {booking.date.isoformat()} at {booking.start_time.strftime('%H:%M')}.",
            booking_status=booking.status,
            payment_status=booking.payment_status,
        )
    return {"reference": booking.reference, "date": booking.date, "start_time": booking.start_time, "status": booking.status}

@router.post("/bookings/{booking_id}/cancel")
def provider_cancel(booking_id: int, payload: CancelBookingIn, background_tasks: BackgroundTasks, db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.provider_id == provider.id).with_for_update())
    if not booking: raise HTTPException(404, "Booking not found")
    if booking.status in {"CANCELLED", "REJECTED", "COMPLETED"}: raise HTTPException(409, "Booking cannot be cancelled in its current state")
    booking.status, booking.cancellation_reason = "CANCELLED", payload.reason
    audit(db, "provider", provider.id, "BOOKING_CANCELLED", "booking", booking.id, {"reason": payload.reason})
    notify(db, "customer", booking.customer_id, "Booking cancelled", f"Booking {booking.reference} was cancelled by the provider.", "BOOKING")
    customer = db.get(Customer, booking.customer_id)
    db.commit()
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
            status_headline="Booking Cancelled",
            status_message=f"Your booking {booking.reference} was cancelled by {provider.business_name}." + (f" Reason: {payload.reason}" if payload.reason else ""),
            booking_status=booking.status,
            payment_status=booking.payment_status,
        )
    return {"reference": booking.reference, "status": booking.status}

@router.post("/customer/bookings/{booking_id}/cancel")
def customer_cancel(booking_id: int, payload: CancelBookingIn, background_tasks: BackgroundTasks, db: Session = Depends(get_db), customer: Customer = Depends(get_current_customer)):
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.customer_id == customer.id).with_for_update())
    if not booking: raise HTTPException(404, "Booking not found")
    if booking.status not in {"PENDING_PAYMENT", "PENDING_CONFIRMATION", "CONFIRMED"}: raise HTTPException(409, "Booking cannot be cancelled")
    provider = db.get(Provider, booking.provider_id)
    rules = provider.rules
    local_now = datetime.now(timezone.utc).astimezone(__import__('zoneinfo').ZoneInfo(provider.timezone)).replace(tzinfo=None)
    appointment = datetime.combine(booking.date, booking.start_time)
    if rules and appointment - local_now < timedelta(hours=rules.cancellation_notice_hours):
        raise HTTPException(400, "The cancellation notice period has passed. Contact the provider.")
    booking.status, booking.cancellation_reason = "CANCELLED", payload.reason
    audit(db, "customer", customer.id, "BOOKING_CANCELLED", "booking", booking.id, {"reason": payload.reason})
    notify(db, "provider", provider.id, "Booking cancelled", f"Customer cancelled {booking.reference}.", "BOOKING")
    db.commit()
    background_tasks.add_task(
        send_booking_status_email,
        to_email=provider.email,
        recipient_name=provider.business_name,
        provider_name=provider.business_name,
        booking_reference=booking.reference,
        service_name=booking.service_name,
        booking_date=booking.date.isoformat(),
        start_time=booking.start_time.strftime("%H:%M"),
        status_headline="Booking Cancelled by Customer",
        status_message=f"{customer.first_name} {customer.last_name} cancelled booking {booking.reference}." + (f" Reason: {payload.reason}" if payload.reason else ""),
        booking_status=booking.status,
        payment_status=booking.payment_status,
    )
    return {"reference": booking.reference, "status": booking.status}

@router.post("/customer/bookings/{booking_id}/reschedule")
def customer_reschedule(booking_id: int, payload: RescheduleBookingIn, background_tasks: BackgroundTasks, db: Session = Depends(get_db), customer: Customer = Depends(get_current_customer)):
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.customer_id == customer.id).with_for_update())
    if not booking: raise HTTPException(404, "Booking not found")
    if booking.status not in {"PENDING_CONFIRMATION", "CONFIRMED"}: raise HTTPException(409, "Booking cannot be rescheduled")
    provider = db.get(Provider, booking.provider_id)
    check_slot(db, provider, payload.appointment_date, payload.start_time, booking.duration_minutes, exclude_booking_id=booking.id)
    booking.date, booking.start_time = payload.appointment_date, payload.start_time
    audit(db, "customer", customer.id, "BOOKING_RESCHEDULED", "booking", booking.id)
    notify(db, "provider", provider.id, "Reschedule requested", f"Customer rescheduled {booking.reference}.", "BOOKING")
    db.commit()
    background_tasks.add_task(
        send_booking_status_email,
        to_email=provider.email,
        recipient_name=provider.business_name,
        provider_name=provider.business_name,
        booking_reference=booking.reference,
        service_name=booking.service_name,
        booking_date=booking.date.isoformat(),
        start_time=booking.start_time.strftime("%H:%M"),
        status_headline="Booking Rescheduled by Customer",
        status_message=f"{customer.first_name} {customer.last_name} rescheduled booking {booking.reference} to {booking.date.isoformat()} at {booking.start_time.strftime('%H:%M')}.",
        booking_status=booking.status,
        payment_status=booking.payment_status,
    )
    return {"reference": booking.reference, "date": booking.date, "start_time": booking.start_time}

@router.post("/payments/{payment_id}/refund")
def record_refund(payment_id: int, payload: RefundIn, db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    payment = db.scalar(select(Payment).join(Booking).where(Payment.id == payment_id, Booking.provider_id == provider.id).with_for_update())
    if not payment: raise HTTPException(404, "Payment not found")
    remaining = payment.amount - payment.refunded_amount
    amount = Decimal(str(payload.amount)).quantize(Decimal("0.01"))
    if payment.status != "VERIFIED" or amount > remaining: raise HTTPException(400, "Refund exceeds the verified, unrefunded payment amount")
    payment.refunded_amount += amount; payment.refund_note = payload.note
    if payment.refunded_amount == payment.amount: payment.status = "REFUNDED"
    booking = payment.booking
    verified_net = sum((p.amount - p.refunded_amount for p in booking.payments if p.status in {"VERIFIED", "REFUNDED"}), Decimal("0"))
    booking.payment_status = "REFUNDED" if verified_net == 0 else ("PAID" if verified_net >= booking.total_price else ("DEPOSIT_PAID" if verified_net >= booking.deposit_required else "PARTIALLY_PAID"))
    audit(db, "provider", provider.id, "PAYMENT_REFUNDED", "payment", payment.id, {"amount": amount, "note": payload.note})
    db.commit(); return {"payment_id": payment.id, "refunded_amount": payment.refunded_amount, "payment_status": booking.payment_status}

@router.post("/internal/jobs/expire-bookings")
def expire_pending_bookings(job_secret: str | None = Header(default=None, alias="X-Job-Secret"), db: Session = Depends(get_db)):
    import os
    expected = os.getenv("BOOKIT_JOB_SECRET")
    if not expected or job_secret != expected:
        raise HTTPException(403, "Job authorization failed")
    now = datetime.now(timezone.utc)
    expired = db.scalars(select(Booking).where(Booking.status == "PENDING_PAYMENT", Booking.expires_at.is_not(None), Booking.expires_at <= now).with_for_update()).all()
    for booking in expired:
        booking.status = "CANCELLED"
        audit(db, "system", None, "BOOKING_EXPIRED", "booking", booking.id)
        notify(db, "customer", booking.customer_id, "Booking expired", f"The payment window for {booking.reference} expired.", "BOOKING")
    db.commit()
    return {"expired_count": len(expired)}
