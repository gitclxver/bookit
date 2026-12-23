from datetime import datetime, timedelta, timezone
from decimal import Decimal
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import BookingViewer, get_current_provider
from app.models.entities import Provider, Customer, Booking, Payment, PaymentMethod
from app.schemas.payment import CashChoiceOut, PaymentMethodPublic, PaymentSubmit, PaymentDecision, CashPaymentIn, PaymentOut
from app.services.booking_service import resolve_rule_for_service
from app.services.customers import booking_email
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

def _cancel_if_expired(db: Session, booking: Booking) -> None:
    if booking.status != "PENDING_PAYMENT" or not booking.expires_at: return
    expiry = booking.expires_at if booking.expires_at.tzinfo else booking.expires_at.replace(tzinfo=timezone.utc)
    if expiry <= datetime.now(timezone.utc):
        booking.status = "CANCELLED"; booking.sync_sessions(); db.commit()
        raise HTTPException(410, "The booking payment window has expired.")

@router.post("/public/bookings/{reference}/cash", response_model=CashChoiceOut)
def choose_cash(reference: str, background_tasks: BackgroundTasks, db: Session = Depends(get_db), viewer: BookingViewer = Depends()):
    booking = viewer.require(db.scalar(select(Booking).where(Booking.reference == reference).with_for_update()))
    if booking.series_id: raise HTTPException(409, f"This session is part of {booking.series_reference}. Choose how to pay there.")
    if booking.pay_in_cash: return booking
    if booking.status not in {"PENDING_PAYMENT", "PENDING_CONFIRMATION", "CONFIRMED"} or booking.payment_status == "PAID":
        raise HTTPException(409, "This booking is not accepting payment.")
    if any(p.status == "AWAITING_VERIFICATION" for p in booking.payments):
        raise HTTPException(409, "The provider is still checking a payment you sent.")
    _cancel_if_expired(db, booking)
    accepts_cash = db.scalar(select(PaymentMethod.id).where(PaymentMethod.provider_id == booking.provider_id, PaymentMethod.method_type == "CASH", PaymentMethod.is_active.is_(True), PaymentMethod.is_deleted.is_(False)).limit(1))
    if not accepts_cash: raise HTTPException(400, "This provider does not take cash.")
    booking.pay_in_cash = True
    if booking.status == "PENDING_PAYMENT": booking.status = "PENDING_CONFIRMATION"
    booking.sync_sessions()
    audit(db, "customer", booking.customer_id, "CASH_CHOSEN", "booking", booking.id)
    notify(db, "provider", booking.provider_id, "Paying in cash", f"{booking.customer_name} will pay cash for booking {booking.reference}.", "BOOKING")
    provider = booking.provider
    db.commit(); db.refresh(booking)
    background_tasks.add_task(
        send_booking_status_email,
        to_email=provider.email,
        to_provider=True,
        recipient_name=provider.business_name,
        provider_name=provider.business_name,
        booking_reference=booking.reference,
        service_name=booking.email_title,
        booking_date=booking.date.isoformat(),
        start_time=booking.start_time.strftime("%H:%M"),
        status_headline="Customer Paying in Cash",
        status_message=f"{booking.customer_name} will pay cash for booking {booking.reference}." + (" Confirm or reject it in your dashboard." if booking.status == "PENDING_CONFIRMATION" else ""),
        booking_status=booking.status,
        payment_status=booking.payment_status,
    )
    return booking

@router.post("/public/bookings/{reference}/payments", response_model=PaymentOut, status_code=201)
def submit_payment(reference: str, payload: PaymentSubmit, background_tasks: BackgroundTasks, db: Session = Depends(get_db), viewer: BookingViewer = Depends()):
    booking = viewer.require(db.scalar(select(Booking).where(Booking.reference == reference).with_for_update()))
    if booking.series_id: raise HTTPException(409, f"This session is part of {booking.series_reference}. Pay for all of its sessions there.")
    changing_from_cash = booking.pay_in_cash and booking.status == "PENDING_CONFIRMATION"
    if booking.status not in {"PENDING_PAYMENT", "CONFIRMED"} and not changing_from_cash: raise HTTPException(409, "This booking is not accepting payment.")
    _cancel_if_expired(db, booking)
    method = db.scalar(select(PaymentMethod).where(PaymentMethod.id == payload.payment_method_id, PaymentMethod.provider_id == booking.provider_id, PaymentMethod.is_active.is_(True), PaymentMethod.is_deleted.is_(False), PaymentMethod.method_type != "CASH"))
    if not method: raise HTTPException(400, "Payment method is not available for this provider.")
    verified = booking.amount_paid
    pending = sum((p.amount for p in booking.payments if p.status == "AWAITING_VERIFICATION"), Decimal("0"))
    outstanding = booking.total_price - verified - pending
    if payload.amount < booking.deposit_required - verified: raise HTTPException(400, "Payment amount is below the remaining required deposit.")
    if payload.amount > outstanding: raise HTTPException(400, "Payment amount exceeds the outstanding booking balance.")
    payment = Payment(booking_id=booking.id, payment_method_id=method.id, amount=payload.amount, currency=booking.currency,
        reference=payload.reference, proof_url=payload.proof_url, status="AWAITING_VERIFICATION")
    booking.payments.append(payment)
    booking.pay_in_cash = False
    booking.refresh_payment_status()
    if booking.status == "PENDING_PAYMENT": booking.status = "PENDING_CONFIRMATION"
    booking.sync_sessions()
    db.flush()
    audit(db, "customer", booking.customer_id, "PAYMENT_SUBMITTED", "payment", payment.id, {"amount": payment.amount})
    notify(db, "provider", booking.provider_id, "Payment submitted", f"Payment submitted for booking {booking.reference}.", "PAYMENT")
    provider = db.get(Provider, booking.provider_id)
    db.commit(); db.refresh(payment)
    if provider and provider.email:
        background_tasks.add_task(
            send_booking_status_email,
            to_email=provider.email,
            to_provider=True,
            recipient_name=provider.business_name,
            provider_name=provider.business_name,
            booking_reference=booking.reference,
            service_name=booking.email_title,
            booking_date=booking.date.isoformat(),
            start_time=booking.start_time.strftime("%H:%M"),
            status_headline="Payment to Review",
            status_message=f"A customer says they paid {booking.currency} {payment.amount} for booking {booking.reference} ({method.display_name}). Review and verify it in your dashboard.",
            booking_status=booking.status,
            payment_status=booking.payment_status,
            is_payment_update=True,
        )
    return payment

@router.get("/payments", response_model=list[PaymentOut])
def provider_payments(db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    return db.scalars(select(Payment).join(Booking).where(Booking.provider_id == provider.id).order_by(Payment.submitted_at.desc())).all()

@router.post("/bookings/{booking_id}/cash", response_model=PaymentOut, status_code=201)
def record_cash(booking_id: int, payload: CashPaymentIn, background_tasks: BackgroundTasks, db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.provider_id == provider.id).with_for_update())
    if not booking: raise HTTPException(404, "Booking not found.")
    if booking.status in {"CANCELLED", "REJECTED"}: raise HTTPException(409, "This booking was cancelled or rejected.")
    if booking.series_id: raise HTTPException(409, f"This session is part of {booking.series_reference}. Record the cash there.")
    now = datetime.now(timezone.utc)
    if booking.status == "PENDING_PAYMENT" and booking.expires_at:
        expiry = booking.expires_at if booking.expires_at.tzinfo else booking.expires_at.replace(tzinfo=timezone.utc)
        if expiry <= now: raise HTTPException(409, "The time to pay for this booking has passed. Create a new booking instead.")
    waiting = sum((p.amount for p in booking.payments if p.status == "AWAITING_VERIFICATION"), Decimal("0"))
    remaining = booking.total_price - booking.amount_paid - waiting
    if payload.amount > remaining:
        raise HTTPException(400, f"Only {booking.currency} {max(remaining, Decimal('0')):.2f} is left to pay." + (" Another payment is waiting for you to check." if waiting else ""))
    note = (payload.note or "").strip() or None
    payment = Payment(payment_method_id=None, amount=payload.amount, currency=booking.currency,
        status="VERIFIED", verified_at=now, provider_note=note, refunded_amount=Decimal("0"))
    booking.payments.append(payment)
    booking.refresh_payment_status()
    newly_confirmed = (
        booking.deposit_required > 0
        and booking.status in {"PENDING_PAYMENT", "PENDING_CONFIRMATION"}
        and booking.amount_paid >= booking.deposit_required
    )
    if newly_confirmed: booking.status = "CONFIRMED"
    booking.sync_sessions()
    db.flush()
    audit(db, "provider", provider.id, "CASH_RECORDED", "payment", payment.id, {"amount": payment.amount, "note": note})
    notify(db, "customer", booking.customer_id, "Cash payment recorded",
           f"{provider.business_name} recorded your cash payment of {payment.currency} {payment.amount} for {booking.reference}."
           + (" Your booking is confirmed." if newly_confirmed else ""), "PAYMENT")
    customer = db.get(Customer, booking.customer_id)
    db.commit(); db.refresh(payment)
    recipient = booking_email(booking, customer)
    if newly_confirmed and recipient:
        background_tasks.add_task(
            send_booking_status_email,
            to_email=recipient,
            recipient_name=booking.customer_name,
            provider_name=provider.business_name,
            booking_reference=booking.reference,
            service_name=booking.email_title,
            booking_date=booking.date.isoformat(),
            start_time=booking.start_time.strftime("%H:%M"),
            status_headline="Payment Received — Booking Confirmed",
            status_message=f"{provider.business_name} received your cash payment of {payment.currency} {payment.amount} and your booking is now confirmed.",
            booking_status=booking.status,
            payment_status=booking.payment_status,
            is_payment_update=True,
        )
    return payment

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
    booking.refresh_payment_status()
    newly_confirmed = False
    if booking.deposit_required > 0 and booking.status in {"PENDING_PAYMENT", "PENDING_CONFIRMATION"}:
        if booking.amount_paid >= booking.deposit_required:
            booking.status, newly_confirmed = "CONFIRMED", True
        elif booking.payment_status != "AWAITING_VERIFICATION":
            booking.status = "PENDING_PAYMENT"
            if booking.expires_at:
                rules = resolve_rule_for_service(db, provider, booking.service)
                booking.expires_at = datetime.now(timezone.utc) + timedelta(minutes=rules.payment_window_minutes)
    booking.sync_sessions()
    if newly_confirmed:
        notify(db, "customer", booking.customer_id, "Payment verified", f"Your booking {booking.reference} has been confirmed.", "PAYMENT")
    else:
        notify(db, "customer", booking.customer_id, "Payment verified" if decision.approved else "Payment not accepted",
               f"Your payment of {payment.currency} {payment.amount} for {booking.reference} was {'verified' if decision.approved else 'not accepted'}.", "PAYMENT")
    audit(db, "provider", provider.id, "PAYMENT_VERIFIED" if decision.approved else "PAYMENT_REJECTED", "payment", payment.id, {"amount": payment.amount, "note": decision.provider_note})
    customer = db.get(Customer, booking.customer_id)
    db.commit(); db.refresh(payment)
    recipient = booking_email(booking, customer)
    if customer and recipient:
        headline = "Payment Verified — Booking Confirmed" if newly_confirmed else ("Payment Verified" if decision.approved else "Payment Not Accepted")
        if newly_confirmed:
            msg = f"Your payment for {booking.reference} was verified and your booking is now confirmed."
        elif decision.approved:
            msg = f"Your payment of {payment.currency} {payment.amount} for {booking.reference} was verified."
        else:
            msg = f"{provider.business_name} could not match your payment of {payment.currency} {payment.amount} for {booking.reference}." + (
                f" Note: {decision.provider_note}" if decision.provider_note else ""
            )
            if booking.status == "PENDING_PAYMENT":
                msg += " Open your booking to send the payment details again."
        background_tasks.add_task(
            send_booking_status_email,
            to_email=recipient,
            recipient_name=f"{customer.first_name} {customer.last_name}".strip(),
            provider_name=provider.business_name,
            booking_reference=booking.reference,
            service_name=booking.email_title,
            booking_date=booking.date.isoformat(),
            start_time=booking.start_time.strftime("%H:%M"),
            status_headline=headline,
            status_message=msg,
            booking_status=booking.status,
            payment_status=booking.payment_status,
            is_payment_update=True,
        )
    return payment
