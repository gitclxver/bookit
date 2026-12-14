from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from zoneinfo import ZoneInfo
import secrets, string
from fastapi import HTTPException
from sqlalchemy import select, or_
from sqlalchemy.orm import Session
from app.models.entities import (
    Provider,
    Service,
    Customer,
    Booking,
    AvailabilityWindow,
    AvailabilityException,
    BookingRule,
)
from app.services.records import audit, notify

BLOCKING_STATUSES = {"PENDING_PAYMENT", "PENDING_CONFIRMATION", "CONFIRMED"}

def make_booking_reference() -> str:
    alphabet = string.ascii_uppercase + string.digits
    return "BK-" + "".join(secrets.choice(alphabet) for _ in range(6))


def calculate_total(service: Service, duration_minutes: int) -> Decimal:
    amount = (
        service.price * Decimal(duration_minutes) / Decimal(60)
        if service.pricing_type == "HOURLY"
        else service.price
    )
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

def _expire_old_pending(bookings):
    now = datetime.now(timezone.utc)
    for booking in bookings:
        if booking.status == "PENDING_PAYMENT" and booking.expires_at:
            expiry = booking.expires_at
            if expiry.tzinfo is None:
                expiry = expiry.replace(tzinfo=timezone.utc)
            if expiry <= now:
                booking.status = "CANCELLED"


def _resolve_rule_for_service(db: Session, provider: Provider, service: Service) -> BookingRule:
    """Return the BookingRule that applies to `service` for `provider`.

    Preference order:
      1. The service's own override (if present).
      2. The provider's default rule (service_id IS NULL).
      3. A freshly-created default rule (ensures downstream code never sees None).
    """
    rule = service.effective_rules
    if rule is not None:
        return rule

    # No override, no default — create a provider default on the fly.
    rule = BookingRule(
        provider_id=provider.id,
        service_id=None,
        deposit_type="PERCENT",
        deposit_percent=0,
        deposit_amount=None,
        min_notice_hours=2,
        max_advance_days=60,
        payment_window_minutes=30,
        cancellation_notice_hours=24,
    )
    db.add(rule)
    db.flush()
    return rule


def check_slot(
    db: Session,
    provider: Provider,
    day,
    start_time,
    duration_minutes: int,
    exclude_booking_id=None,
    *,
    rule: BookingRule | None = None,
):
    """Validate the requested slot against availability, existing bookings, and
    the effective booking rule for the service being booked.

    `rule` should be the effective BookingRule for the service (override or
    provider default). If omitted, we fall back to the provider default only —
    callers should pass it explicitly to honour per-service overrides.
    """
    start = datetime.combine(day, start_time)
    end = start + timedelta(minutes=duration_minutes)
    if end.date() != day:
        raise HTTPException(400, "Appointments cannot cross midnight.")

    if rule is None:
        rule = db.scalar(
            select(BookingRule).where(
                BookingRule.provider_id == provider.id,
                BookingRule.service_id.is_(None),
            )
        )

    local_now = datetime.now(ZoneInfo(provider.timezone)).replace(tzinfo=None)
    if rule:
        if start < local_now + timedelta(hours=rule.min_notice_hours):
            raise HTTPException(400, "This appointment does not meet the minimum booking notice.")
        if start > local_now + timedelta(days=rule.max_advance_days):
            raise HTTPException(400, "This appointment is too far in advance.")

    exception = db.scalar(
        select(AvailabilityException).where(
            AvailabilityException.provider_id == provider.id,
            AvailabilityException.exception_date == day,
        )
    )
    if exception:
        if exception.is_closed:
            raise HTTPException(400, "The provider is unavailable on this date.")
        windows = [(exception.start_time, exception.end_time)]
    else:
        rows = db.scalars(
            select(AvailabilityWindow).where(
                AvailabilityWindow.provider_id == provider.id,
                AvailabilityWindow.weekday == day.weekday(),
            )
        ).all()
        windows = [(r.start_time, r.end_time) for r in rows]

    if not any(start_time >= opening and end.time() <= closing for opening, closing in windows):
        raise HTTPException(400, "The selected time is outside the provider's availability.")

    query = select(Booking).where(
        Booking.provider_id == provider.id,
        Booking.date == day,
        Booking.status.in_(BLOCKING_STATUSES),
    )
    if exclude_booking_id is not None:
        query = query.where(Booking.id != exclude_booking_id)
    existing = db.scalars(query.with_for_update()).all()
    _expire_old_pending(existing)
    for old in existing:
        if old.status not in BLOCKING_STATUSES:
            continue
        old_start = datetime.combine(old.date, old.start_time)
        old_end = old_start + timedelta(minutes=old.duration_minutes)
        if start < old_end and end > old_start:
            raise HTTPException(409, "This time slot is no longer available.")


def create_booking(
    db: Session,
    provider: Provider,
    payload,
    idempotency_key: str | None = None,
    customer_override: Customer | None = None,
):
    db.scalar(select(Provider).where(Provider.id == provider.id).with_for_update())

    if idempotency_key:
        previous = db.scalar(
            select(Booking).where(
                Booking.provider_id == provider.id,
                Booking.idempotency_key == idempotency_key,
            )
        )
        if previous:
            return previous

    service = db.scalar(
        select(Service).where(
            Service.id == payload.service_id,
            Service.provider_id == provider.id,
            Service.is_active.is_(True),
        )
    )
    if not service:
        raise HTTPException(404, "Service not found or unavailable.")

    duration = payload.duration_minutes or service.duration_minutes

    # Resolve the effective rule for THIS service (per-service override or
    # provider default) and pass it to check_slot so notice/advance limits
    # respect per-service configuration.
    rules = _resolve_rule_for_service(db, provider, service)

    check_slot(
        db,
        provider,
        payload.appointment_date,
        payload.start_time,
        duration,
        rule=rules,
    )

    identity_conditions = []
    if payload.email:
        identity_conditions.append(Customer.email == payload.email)
    if payload.phone:
        identity_conditions.append(Customer.phone == payload.phone)
    guest_match = (
        select(Customer).where(Customer.password_hash.is_(None), or_(*identity_conditions))
        if identity_conditions
        else None
    )
    customer = customer_override or (
        db.scalar(guest_match) if guest_match is not None else None
    )
    if customer is None:
        customer = Customer(
            first_name=payload.first_name,
            last_name=payload.last_name,
            email=payload.email,
            phone=payload.phone,
        )
        db.add(customer)
        db.flush()
    elif customer_override is None:
        customer.first_name, customer.last_name = payload.first_name, payload.last_name
        if payload.email:
            customer.email = payload.email
        if payload.phone:
            customer.phone = payload.phone

    total = calculate_total(service, duration)

    # Deposit: use the effective rule (percent OR fixed) via the helper.
    # resolved_deposit() handles both modes and clamps FIXED to total.
    deposit = rules.resolved_deposit(total)

    requires_payment = deposit > 0

    booking = Booking(
        reference=make_booking_reference(),
        provider_id=provider.id,
        customer_id=customer.id,
        service_id=service.id,
        service_name=service.name,
        date=payload.appointment_date,
        start_time=payload.start_time,
        duration_minutes=duration,
        currency=provider.currency,
        total_price=total,
        deposit_required=deposit,
        status="PENDING_PAYMENT" if requires_payment else "PENDING_CONFIRMATION",
        payment_status="UNPAID",
        expires_at=(
            datetime.now(timezone.utc) + timedelta(minutes=rules.payment_window_minutes)
            if requires_payment
            else None
        ),
        notes=payload.notes,
        idempotency_key=idempotency_key,
    )
    db.add(booking)
    db.flush()

    audit(
        db, "customer", customer.id, "BOOKING_CREATED", "booking", booking.id,
        {"reference": booking.reference},
    )
    notify(
        db, "provider", provider.id, "New booking request",
        f"{booking.reference} — {service.name}", "BOOKING",
    )

    db.commit()
    db.refresh(booking)
    return booking