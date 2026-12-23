from datetime import datetime, date, time
from decimal import Decimal
from sqlalchemy import (
    Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text, Time,
    UniqueConstraint, CheckConstraint, func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base
from app.security import create_calendar_key


class Provider(Base):
    __tablename__ = "providers"

    id: Mapped[int] = mapped_column(primary_key=True)
    business_name: Mapped[str] = mapped_column(String(120), nullable=False)
    username: Mapped[str] = mapped_column(String(30), unique=True, index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(40))
    description: Mapped[str | None] = mapped_column(Text)
    location: Mapped[str | None] = mapped_column(String(180))
    maps_url: Mapped[str | None] = mapped_column(String(500))
    timezone: Mapped[str] = mapped_column(String(64), default="Africa/Windhoek", nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="NAD", nullable=False)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    awaiting_verification: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    theme: Mapped[str | None] = mapped_column(String(5))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    services = relationship("Service", back_populates="provider", cascade="all, delete-orphan")
    availability = relationship("AvailabilityWindow", back_populates="provider", cascade="all, delete-orphan")

    # The provider-wide default rule (the row where service_id IS NULL).
    rules = relationship(
        "BookingRule",
        back_populates="provider",
        uselist=False,
        primaryjoin="and_(BookingRule.provider_id == Provider.id, BookingRule.service_id.is_(None))",
        cascade="all, delete-orphan",
    )

    payment_methods = relationship("PaymentMethod", back_populates="provider", cascade="all, delete-orphan")
    discounts = relationship("Discount", cascade="all, delete-orphan", order_by="Discount.id")


class Customer(Base):
    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(primary_key=True)
    first_name: Mapped[str] = mapped_column(String(80), nullable=False)
    last_name: Mapped[str] = mapped_column(String(80), nullable=False)
    email: Mapped[str | None] = mapped_column(String(255), index=True)
    phone: Mapped[str | None] = mapped_column(String(40), index=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    awaiting_verification: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    theme: Mapped[str | None] = mapped_column(String(5))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Admin(Base):
    __tablename__ = "admins"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_super: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Service(Base):
    __tablename__ = "services"

    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    pricing_type: Mapped[str] = mapped_column(String(10), nullable=False)  # FIXED or HOURLY
    price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    duration_step_minutes: Mapped[int] = mapped_column(Integer, default=30, server_default="30", nullable=False)
    flexible_duration: Mapped[bool] = mapped_column(
        Boolean, default=lambda context: context.get_current_parameters()["pricing_type"] == "HOURLY", nullable=False
    )
    max_duration_minutes: Mapped[int | None] = mapped_column(Integer)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    provider = relationship("Provider", back_populates="services")

    # Optional per-service override. If set, this rule wins over the provider default.
    rule_override = relationship(
        "BookingRule",
        back_populates="service",
        uselist=False,
        cascade="all, delete-orphan",
        primaryjoin="and_(BookingRule.service_id == Service.id)",
    )

    @property
    def effective_rules(self) -> "BookingRule | None":
        """Service-specific override if set, otherwise the provider's default rule."""
        return self.rule_override or self.provider.rules

    @property
    def discounts(self) -> "list[Discount]":
        return [d for d in self.provider.discounts if d.is_active and d.service_id in {None, self.id}]

    __table_args__ = (
        CheckConstraint("pricing_type IN ('FIXED', 'HOURLY')", name="ck_service_pricing_type"),
        CheckConstraint("price > 0", name="ck_service_price_positive"),
        CheckConstraint("duration_minutes > 0", name="ck_service_duration_positive"),
    )


class Discount(Base):
    __tablename__ = "discounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id", ondelete="CASCADE"), index=True)
    service_id: Mapped[int | None] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    kind: Mapped[str] = mapped_column(String(10), nullable=False)
    min_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    max_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    percent: Mapped[int] = mapped_column(Integer, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true", nullable=False)

    __table_args__ = (
        CheckConstraint("kind IN ('GROUP', 'SESSIONS')", name="ck_discount_kind"),
        CheckConstraint("percent BETWEEN 1 AND 90", name="ck_discount_percent"),
        CheckConstraint("min_quantity >= 2 AND max_quantity >= min_quantity", name="ck_discount_quantity"),
    )


class AvailabilityWindow(Base):
    __tablename__ = "availability"

    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id", ondelete="CASCADE"), index=True)
    weekday: Mapped[int] = mapped_column(Integer, nullable=False)  # Monday=0 ... Sunday=6
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)

    provider = relationship("Provider", back_populates="availability")

    __table_args__ = (
        CheckConstraint("weekday BETWEEN 0 AND 6", name="ck_availability_weekday"),
        CheckConstraint("start_time < end_time", name="ck_availability_time_order"),
    )


class AvailabilityException(Base):
    __tablename__ = "availability_exceptions"

    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id", ondelete="CASCADE"), index=True)
    exception_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_closed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    start_time: Mapped[time | None] = mapped_column(Time)
    end_time: Mapped[time | None] = mapped_column(Time)
    note: Mapped[str | None] = mapped_column(String(255))


class BookingRule(Base):
    __tablename__ = "booking_rules"

    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(
        ForeignKey("providers.id", ondelete="CASCADE"), index=True, nullable=False
    )

    service_id: Mapped[int | None] = mapped_column(
        ForeignKey("services.id", ondelete="CASCADE"), index=True, nullable=True
    )

    deposit_type: Mapped[str] = mapped_column(
        String(10), default="PERCENT", server_default="PERCENT", nullable=False
    )
    deposit_percent: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    deposit_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)

    min_notice_hours: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    max_advance_days: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    payment_window_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    cancellation_notice_hours: Mapped[int] = mapped_column(Integer, default=24, nullable=False)

    provider = relationship("Provider", back_populates="rules")
    service = relationship("Service", back_populates="rule_override")

    def resolved_deposit(self, price: Decimal) -> Decimal:
        """Deposit to charge for a booking given the service price.

        FIXED is clamped to the price so a fixed deposit can never exceed the
        booking total. PERCENT rounds to 2 dp.
        """
        if self.deposit_type == "FIXED":
            amount = self.deposit_amount or Decimal("0")
            return min(amount, price)
        return (price * Decimal(self.deposit_percent) / Decimal("100")).quantize(
            Decimal("0.01")
        )

    __table_args__ = (
        CheckConstraint(
            "deposit_type IN ('PERCENT', 'FIXED')", name="ck_rules_deposit_type"
        ),
        CheckConstraint("deposit_percent BETWEEN 0 AND 100", name="ck_rules_deposit"),
        CheckConstraint(
            "deposit_amount IS NULL OR deposit_amount >= 0",
            name="ck_rules_deposit_amount_positive",
        ),
        CheckConstraint(
            "(deposit_type = 'PERCENT') OR "
            "(deposit_type = 'FIXED' AND deposit_amount IS NOT NULL)",
            name="ck_rules_deposit_consistent",
        ),
        CheckConstraint("min_notice_hours >= 0", name="ck_rules_min_notice"),
        CheckConstraint("max_advance_days > 0", name="ck_rules_advance"),
        CheckConstraint("payment_window_minutes > 0", name="ck_rules_payment_window"),
        UniqueConstraint("service_id", name="uq_rules_service"),
        UniqueConstraint("provider_id", "service_id", name="uq_rules_provider_service"),
    )


class PaymentMethod(Base):
    __tablename__ = "payment_methods"

    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id", ondelete="CASCADE"), index=True)
    method_type: Mapped[str] = mapped_column(String(30), nullable=False)  # EFT, DIRECT_DEPOSIT, EWALLET, EASYWALLET, MOBILE_WALLET, CASH
    display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    bank_name: Mapped[str | None] = mapped_column(String(100))
    account_holder: Mapped[str | None] = mapped_column(String(120))
    account_number: Mapped[str | None] = mapped_column(String(80))
    phone_number: Mapped[str | None] = mapped_column(String(40))
    branch_code: Mapped[str | None] = mapped_column(String(40))
    instructions: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)

    provider = relationship("Provider", back_populates="payment_methods")

    __table_args__ = (
        CheckConstraint(
            "method_type IN ('EFT', 'DIRECT_DEPOSIT', 'EWALLET', 'EASYWALLET', 'MOBILE_WALLET', 'CASH')",
            name="ck_payment_method_type",
        ),
    )


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(24), unique=True, index=True, nullable=False)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"), index=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("customers.id"), index=True)
    service_id: Mapped[int] = mapped_column(ForeignKey("services.id"), index=True)
    service_name: Mapped[str] = mapped_column(String(120), nullable=False)
    date: Mapped[date] = mapped_column(Date, nullable=False)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    total_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    deposit_required: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="PENDING_PAYMENT", nullable=False)
    payment_status: Mapped[str] = mapped_column(String(30), default="UNPAID", nullable=False)
    pay_in_cash: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    notes: Mapped[str | None] = mapped_column(Text)
    cancellation_reason: Mapped[str | None] = mapped_column(Text)
    people: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    discount_name: Mapped[str | None] = mapped_column(String(80))
    discount_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0, server_default="0", nullable=False)
    series_id: Mapped[int | None] = mapped_column(ForeignKey("bookings.id"), index=True)
    session_number: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    session_count: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    rescheduled_from_id: Mapped[int | None] = mapped_column(ForeignKey("bookings.id"))
    idempotency_key: Mapped[str | None] = mapped_column(String(100))
    contact_email: Mapped[str | None] = mapped_column(String(255))
    contact_email_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
    contact_email_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    contact_email_sends: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    provider = relationship("Provider")
    customer = relationship("Customer")
    service = relationship("Service")
    payments = relationship("Payment", back_populates="booking", cascade="all, delete-orphan")
    series = relationship("Booking", foreign_keys=[series_id], remote_side=[id], back_populates="sessions")
    sessions = relationship("Booking", foreign_keys=[series_id], back_populates="series", order_by="Booking.session_number")

    __table_args__ = (
        CheckConstraint("duration_minutes > 0", name="ck_booking_duration"),
        CheckConstraint("total_price >= 0 AND deposit_required >= 0", name="ck_booking_amounts"),
        UniqueConstraint("provider_id", "idempotency_key", name="uq_booking_provider_idempotency"),
    )

    @property
    def provider_name(self) -> str:
        return self.provider.business_name

    @property
    def provider_username(self) -> str:
        return self.provider.username

    @property
    def series_reference(self) -> str | None:
        return self.series.reference if self.series_id else None

    @property
    def calendar_key(self) -> str:
        return create_calendar_key(self.reference)

    @property
    def email_title(self) -> str:
        extras = []
        if self.series_id: extras.append(f"session {self.session_number} of {self.session_count}")
        elif self.session_count > 1: extras.append(f"{self.session_count} sessions")
        if self.people > 1: extras.append(f"{self.people} people")
        return f"{self.service_name} ({', '.join(extras)})" if extras else self.service_name

    @property
    def customer_name(self) -> str:
        return f"{self.customer.first_name} {self.customer.last_name}".strip()

    @property
    def customer_phone(self) -> str | None:
        return self.customer.phone

    @property
    def amount_paid(self) -> Decimal:
        return sum(
            (p.amount - p.refunded_amount for p in self.payments if p.status in {"VERIFIED", "REFUNDED"}),
            Decimal("0.00"),
        )

    def refresh_payment_status(self) -> None:
        paid = self.amount_paid
        statuses = {p.status for p in self.payments}
        if paid > 0 and paid >= self.total_price: self.payment_status = "PAID"
        elif self.deposit_required > 0 and paid >= self.deposit_required: self.payment_status = "DEPOSIT_PAID"
        elif "AWAITING_VERIFICATION" in statuses: self.payment_status = "AWAITING_VERIFICATION"
        elif paid > 0: self.payment_status = "PARTIALLY_PAID"
        elif "REFUNDED" in statuses: self.payment_status = "REFUNDED"
        elif "REJECTED" in statuses: self.payment_status = "REJECTED"
        else: self.payment_status = "UNPAID"
        for session in self.sessions: session.payment_status = self.payment_status

    def sync_sessions(self) -> None:
        ended = self.status in {"CANCELLED", "REJECTED"}
        for session in self.sessions:
            if session.status in {"PENDING_PAYMENT", "PENDING_CONFIRMATION"} and self.status != "COMPLETED":
                session.status, session.expires_at = self.status, self.expires_at
            elif ended and session.status == "CONFIRMED":
                session.status = "CANCELLED"
            if ended and session.status == self.status: session.cancellation_reason = self.cancellation_reason


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id", ondelete="CASCADE"), index=True)
    payment_method_id: Mapped[int | None] = mapped_column(ForeignKey("payment_methods.id"))
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    reference: Mapped[str | None] = mapped_column(String(120))
    proof_url: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), default="AWAITING_VERIFICATION", nullable=False)
    provider_note: Mapped[str | None] = mapped_column(Text)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    refunded_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=0, nullable=False)
    refund_note: Mapped[str | None] = mapped_column(Text)

    booking = relationship("Booking", back_populates="payments")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_type: Mapped[str] = mapped_column(String(20), nullable=False)
    actor_id: Mapped[int | None] = mapped_column(Integer)
    action: Mapped[str] = mapped_column(String(100), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(50), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(80))
    details: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    recipient_type: Mapped[str] = mapped_column(String(20), nullable=False)
    recipient_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    notification_type: Mapped[str] = mapped_column(String(50), default="GENERAL", nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)