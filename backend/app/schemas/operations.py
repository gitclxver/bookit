from pydantic import BaseModel, Field, ConfigDict
from datetime import date, datetime
from decimal import Decimal
from app.schemas.common import LocalTime, Text

class RescheduleBookingIn(BaseModel):
    appointment_date: date
    start_time: LocalTime

class CancelBookingIn(BaseModel):
    reason: Text | None = Field(default=None, max_length=1000)

class RefundIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    note: Text | None = Field(default=None, max_length=1000)

class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    notification_type: str
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
