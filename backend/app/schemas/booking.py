from datetime import date, time, datetime
from decimal import Decimal
from pydantic import BaseModel, Field
from app.schemas.common import Email, LocalTime, Name, ORMModel, Phone, Text

class BookingCreate(BaseModel):
    service_id: int
    first_name: Name = Field(min_length=1, max_length=80)
    last_name: Name = Field(min_length=1, max_length=80)
    email: Email | None = None
    phone: Phone | None = Field(default=None, max_length=40)
    appointment_date: date
    start_time: LocalTime
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    notes: Text | None = Field(default=None, max_length=5000)
    people: int = Field(default=1, ge=1, le=100)
    extra_dates: list[date] = Field(default_factory=list, max_length=11)

class SessionOut(ORMModel):
    reference: str
    date: date
    start_time: time
    status: str

class BookingOut(ORMModel):
    id: int
    reference: str
    provider_id: int
    customer_id: int
    service_id: int
    service_name: str
    date: date
    start_time: time
    duration_minutes: int
    currency: str
    total_price: Decimal
    deposit_required: Decimal
    status: str
    payment_status: str
    expires_at: datetime | None
    notes: str | None
    people: int
    discount_name: str | None
    discount_amount: Decimal
    pay_in_cash: bool
    calendar_key: str
    session_number: int
    session_count: int
    series_reference: str | None

class BookingCreatedOut(BookingOut):
    access_token: str | None = None

class BookingAccessIn(BaseModel):
    contact: str = Field(min_length=3, max_length=255)

class ProviderBookingOut(BookingOut):
    customer_name: str
    customer_phone: str | None
    amount_paid: Decimal

class BookingEmailIn(BaseModel):
    email: Email | None = None

class CustomerBookingOut(BookingOut):
    provider_name: str
    provider_username: str

class BookingStatusUpdate(BaseModel):
    status: str = Field(pattern="^(CONFIRMED|REJECTED|CANCELLED|COMPLETED)$")

class BookingTrackOut(BaseModel):
    reference: str
    provider_name: str
    provider_username: str
    service_name: str
    date: date
    start_time: time
    duration_minutes: int
    currency: str
    total_price: Decimal
    deposit_required: Decimal
    status: str
    payment_status: str
    expires_at: datetime | None = None
    email_state: str = "account"
    email_hint: str | None = None
    people: int = 1
    discount_name: str | None = None
    discount_amount: Decimal = Decimal("0")
    series_reference: str | None = None
    sessions: list[SessionOut] = []
    pay_in_cash: bool = False
    calendar_key: str
    access_token: str | None = None

class CustomerBookingCreate(BaseModel):
    service_id: int
    appointment_date: date
    start_time: LocalTime
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    notes: Text | None = Field(default=None, max_length=5000)
    people: int = Field(default=1, ge=1, le=100)
    extra_dates: list[date] = Field(default_factory=list, max_length=11)
