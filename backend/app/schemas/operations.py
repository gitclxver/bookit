from pydantic import BaseModel, Field, ConfigDict
from datetime import date, time, datetime

class RescheduleBookingIn(BaseModel):
    appointment_date: date
    start_time: time

class CancelBookingIn(BaseModel):
    reason: str | None = Field(default=None, max_length=1000)

class RefundIn(BaseModel):
    amount: float = Field(gt=0)
    note: str | None = Field(default=None, max_length=1000)

class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    notification_type: str
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
