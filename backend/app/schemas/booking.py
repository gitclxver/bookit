from datetime import date, time, datetime
from decimal import Decimal
from pydantic import BaseModel, Field, EmailStr
from app.schemas.common import ORMModel

class BookingCreate(BaseModel):
    service_id: int
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    email: EmailStr | None = None
    phone: str | None = None
    appointment_date: date
    start_time: time
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    notes: str | None = None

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

class CustomerBookingCreate(BaseModel):
    service_id: int
    appointment_date: date
    start_time: time
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    notes: str | None = None
