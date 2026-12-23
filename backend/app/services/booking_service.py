from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from zoneinfo import ZoneInfo
import secrets
from fastapi import HTTPException
from sqlalchemy import func, select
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

REFERENCE_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def make_booking_reference(db: Session) -> str:
    while True:
        reference = "BK-" + "".join(secrets.choice(REFERENCE_CHARACTERS) for _ in range(6))
        if db.scalar(select(Booking.id).where(Booking.reference == reference)) is None:
            return reference


def duration_label(minutes: int) -> str:
    hours, rest = divmod(minutes, 60)
    parts = [f"{hours} hr" if hours else "", f"{rest} min" if rest else ""]
    return " ".join(part for part in parts if part)


def calculate_total(service: Service, duration_minutes: int) -> Decimal:
    amount = (
        service.price * Decimal(duration_minutes) / Decimal(60)
        if service.pricing_type == "HOURLY"
        else service.price
    )
    return amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

def best_discount(service: Service, people: int, sessions: int):
    earned = [d for d in service.discounts if (people if d.kind == "GROUP" else sessions) >= d.min_quantity]
    return max(earned, key=lambda d: d.percent, default=None)


def _check_quantity(service: Service, kind: str, quantity: int, noun: str) -> None:
    limit = max((d.max_quantity for d in service.discounts if d.kind == kind), default=1)
    if quantity > limit:
        raise HTTPException(
            400,
            f"You can book up to {limit} {noun} at once for this service." if limit > 1
            else f"This service cannot be booked for several {noun} at once.",
        )


def _expire_old_pending(bookings):
    now = datetime.now(timezone.utc)
    for booking in bookings:
        if booking.status == "PENDING_PAYMENT" and booking.expires_at:
            expiry = booking.expires_at
            if expiry.tzinfo is None:
                expiry = expiry.replace(tzinfo=timezone.utc)
            if expiry <= now:
                booking.status = "CANCELLED"


def resolve_rule_for_service(db: Session, provider: Provider, service: Service) -> BookingRule:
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


def lock_schedule(db: Session, provider_id: int | None) -> None:
    db.scalar(select(Provider.id).where(Provider.id == provider_id).with_for_update())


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
    any_duration: bool = False,
):
    lock_schedule(db, provider.id)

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

    duration = service.duration_minutes
    if payload.duration_minutes and (any_duration or service.flexible_duration):
        duration = payload.duration_minutes
        if not any_duration and duration < min(15, service.duration_minutes):
            raise HTTPException(400, "Please book at least 15 minutes.")
        if not any_duration and service.max_duration_minutes and duration > service.max_duration_minutes:
            raise HTTPException(400, f"The longest booking for this service is {duration_label(service.max_duration_minutes)}.")
        if not any_duration and (duration - service.duration_minutes) % service.duration_step_minutes:
            raise HTTPException(400, f"This service is booked in steps of {duration_label(service.duration_step_minutes)}.")

    # Resolve the effective rule for THIS service (per-service override or
    # provider default) and pass it to check_slot so notice/advance limits
    # respect per-service configuration.
    rules = resolve_rule_for_service(db, provider, service)

    dates = [payload.appointment_date, *sorted(payload.extra_dates)]
    if len(set(dates)) != len(dates) or dates != sorted(dates):
        raise HTTPException(400, "Each session needs its own date, after the first one.")
    _check_quantity(service, "GROUP", payload.people, "people")
    _check_quantity(service, "SESSIONS", len(dates), "sessions")
    for day in dates:
        try:
            check_slot(db, provider, day, payload.start_time, duration, rule=rules)
        except HTTPException as error:
            if len(dates) == 1:
                raise
            raise HTTPException(error.status_code, f"{day.isoformat()}: {error.detail}")

    guest_match = select(Customer).where(
        Customer.password_hash.is_(None),
        func.lower(Customer.first_name) == payload.first_name.lower(),
        func.lower(Customer.last_name) == payload.last_name.lower(),
        func.lower(Customer.email) == payload.email.lower() if payload.email else Customer.email.is_(None),
        Customer.phone == payload.phone if payload.phone else Customer.phone.is_(None),
    ).limit(1)
    customer = customer_override or (
        db.scalar(guest_match) if payload.email or payload.phone else None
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

    full_price = calculate_total(service, duration) * payload.people * len(dates)
    discount = best_discount(service, payload.people, len(dates))
    discount_amount = (
        (full_price * discount.percent / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if discount else Decimal("0.00")
    )
    total = full_price - discount_amount

    # Deposit: use the effective rule (percent OR fixed) via the helper.
    # resolved_deposit() handles both modes and clamps FIXED to total.
    deposit = rules.resolved_deposit(total)

    requires_payment = deposit > 0

    booking = Booking(
        reference=make_booking_reference(db),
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
        contact_email=payload.email if customer_override is None else None,
        people=payload.people,
        discount_name=discount.name if discount else None,
        discount_amount=discount_amount,
        session_count=len(dates),
    )
    db.add(booking)
    db.flush()
    for number, day in enumerate(dates[1:], start=2):
        booking.sessions.append(Booking(
            reference=make_booking_reference(db), provider_id=provider.id, customer_id=customer.id,
            service_id=service.id, service_name=service.name, date=day, start_time=payload.start_time,
            duration_minutes=duration, currency=provider.currency, total_price=Decimal("0"),
            deposit_required=Decimal("0"), status=booking.status, payment_status="UNPAID",
            expires_at=booking.expires_at, notes=payload.notes, people=payload.people,
            session_number=number, session_count=len(dates),
        ))
    db.flush()

    audit(
        db, "customer", customer.id, "BOOKING_CREATED", "booking", booking.id,
        {"reference": booking.reference},
    )
    notify(
        db, "provider", provider.id, "New booking request",
        f"{booking.reference} — {booking.email_title}", "BOOKING",
    )

    db.commit()
    db.refresh(booking)
    return booking