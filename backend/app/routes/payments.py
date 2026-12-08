from datetime import datetime, timezone
from decimal import Decimal
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_provider
from app.models.entities import Provider, Customer, Booking, Payment, PaymentMethod
from app.schemas.payment import PaymentMethodPublic, PaymentSubmit, PaymentDecision, PaymentOut
from app.services.email import send_booking_status_email
from app.services.records import audit, notify

router = APIRouter(tags=["Payments"])

@router.get("/public/providers/{username}/payment-methods", response_model=list[PaymentMethodPublic])
def public_payment_methods(username: str, db: Session = Depends(get_db)):
    provider = db.scalar(select(Provider).where(Provider.username == username, Provider.is_active.is_(True)))
    if not provider: raise HTTPException(404, "Provider not found.")
    return db.scalars(
        select(PaymentMethod).where(
            PaymentMethod.provider_id == provider.id,
            PaymentMethod.is_active.is_(True),
            PaymentMethod.is_deleted.is_(False),
        )
    ).all()

@router.post("/public/bookings/{reference}/payments", response_model=PaymentOut, status_code=201)
def submit_payment(reference: str, payload: PaymentSubmit, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    booking = db.scalar(select(Booking).where(Booking.reference == reference).with_for_update())
    if not booking: raise HTTPException(404, "Booking not found.")
    if booking.status not in {"PENDING_PAYMENT", "CONFIRMED"}: raise HTTPException(409, "This booking is not accepting payment.")
    if booking.expires_at:
        expiry = booking.expires_at if booking.expires_at.tzinfo else booking.expires_at.replace(tzinfo=timezone.utc)
        if expiry <= datetime.now(timezone.utc):
            booking.status = "CANCELLED"; db.commit(); raise HTTPException(410, "The booking payment window has expired.")
    method = db.scalar(select(PaymentMethod).where(PaymentMethod.id == payload.payment_method_id, PaymentMethod.provider_id == booking.provider_id, PaymentMethod.is_active.is_(True), PaymentMethod.is_deleted.is_(False)))
    if not method: raise HTTPException(400, "Payment method is not available for this provider.")
    verified = sum((p.amount - p.refunded_amount for p in booking.payments if p.status in {"VERIFIED", "REFUNDED"}), Decimal("0"))
    pending = sum((p.amount for p in booking.payments if p.status == "AWAITING_VERIFICATION"), Decimal("0"))
    outstanding = booking.total_price - verified - pending
    if payload.amount < booking.deposit_required - verified: raise HTTPException(400, "Payment amount is below the remaining required deposit.")
    if payload.amount > outstanding: raise HTTPException(400, "Payment amount exceeds the outstanding booking balance.")
    payment = Payment(booking_id=booking.id, payment_method_id=method.id, amount=payload.amount, currency=booking.currency,
        reference=payload.reference, proof_url=payload.proof_url, status="AWAITING_VERIFICATION")
    booking.payment_status = "AWAITING_VERIFICATION"
    if booking.status == "PENDING_PAYMENT": booking.status = "PENDING_CONFIRMATION"
    db.add(payment); db.flush()
    audit(db, "customer", booking.customer_id, "PAYMENT_SUBMITTED", "payment", payment.id)
    notify(db, "provider", booking.provider_id, "Payment submitted", f"Payment submitted for booking {booking.reference}.", "PAYMENT")
    provider = db.get(Provider, booking.provider_id)
    db.commit(); db.refresh(payment)
    if provider and provider.email:
        background_tasks.add_task(
            send_booking_status_email,
            to_email=provider.email,
            recipient_name=provider.business_name,
            provider_name=provider.business_name,
            booking_reference=booking.reference,
            service_name=booking.service_name,
            booking_date=booking.date.isoformat(),
            start_time=booking.start_time.strftime("%H:%M"),
            status_headline="Payment Confirmation Submitted",
            status_message=f"A customer submitted payment confirmation of {booking.currency} {payment.amount} for booking {booking.reference} ({method.display_name}). Review and verify it in your dashboard.",
            booking_status=booking.status,
            payment_status=booking.payment_status,
            is_payment_update=True,
        )
    return payment

@router.get("/payments", response_model=list[PaymentOut])
def provider_payments(db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    return db.scalars(select(Payment).join(Booking).where(Booking.provider_id == provider.id).order_by(Payment.submitted_at.desc())).all()

@router.post("/payments/{payment_id}/verify", response_model=PaymentOut)
def verify_payment(payment_id: int, decision: PaymentDecision, background_tasks: BackgroundTasks, db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    payment = db.scalar(select(Payment).join(Booking).where(Payment.id == payment_id, Booking.provider_id == provider.id).with_for_update())
    if not payment: raise HTTPException(404, "Payment not found.")
    if payment.status != "AWAITING_VERIFICATION": raise HTTPException(409, "This payment has already been processed.")
    booking = payment.booking; payment.provider_note = decision.provider_note
    if decision.approved:
        payment.status = "VERIFIED"; payment.verified_at = datetime.now(timezone.utc)
    else:
        payment.status = "REJECTED"
    verified_total = sum((p.amount - p.refunded_amount for p in booking.payments if p.status in {"VERIFIED", "REFUNDED"}), Decimal("0"))
    pending_total = sum((p.amount for p in booking.payments if p.status == "AWAITING_VERIFICATION"), Decimal("0"))
    if verified_total >= booking.total_price: booking.payment_status = "PAID"
    elif verified_total >= booking.deposit_required and booking.deposit_required > 0: booking.payment_status = "DEPOSIT_PAID"
    elif verified_total > 0: booking.payment_status = "PARTIALLY_PAID"
    elif pending_total > 0: booking.payment_status = "AWAITING_VERIFICATION"
    elif any(p.status == "REJECTED" for p in booking.payments): booking.payment_status = "REJECTED"
    else: booking.payment_status = "UNPAID"
    if verified_total >= booking.deposit_required:
        booking.status = "CONFIRMED"
        notify(db, "customer", booking.customer_id, "Payment verified", f"Your booking {booking.reference} has been confirmed.", "PAYMENT")
    else:
        booking.status = "PENDING_PAYMENT"
    audit(db, "provider", provider.id, "PAYMENT_VERIFIED" if decision.approved else "PAYMENT_REJECTED", "payment", payment.id)
    customer = db.get(Customer, booking.customer_id)
    db.commit(); db.refresh(payment)
    if customer and customer.email:
        headline = "Payment Verified — Booking Confirmed" if booking.status == "CONFIRMED" else ("Payment Rejected" if not decision.approved else "Payment Updated")
        msg = (
            f"Your payment for {booking.reference} was verified and your booking is now confirmed."
            if booking.status == "CONFIRMED"
            else f"Your payment status for {booking.reference} is now {booking.payment_status.lower().replace('_', ' ')}."
        )
        background_tasks.add_task(
            send_booking_status_email,
            to_email=customer.email,
            recipient_name=f"{customer.first_name} {customer.last_name}".strip(),
            provider_name=provider.business_name,
            booking_reference=booking.reference,
            service_name=booking.service_name,
            booking_date=booking.date.isoformat(),
            start_time=booking.start_time.strftime("%H:%M"),
            status_headline=headline,
            status_message=msg,
            booking_status=booking.status,
            payment_status=booking.payment_status,
            is_payment_update=True,
        )
    return payment
