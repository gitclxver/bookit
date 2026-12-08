from datetime import date, time
from pydantic import BaseModel, Field, model_validator
from app.schemas.common import ORMModel

class AvailabilityWindowIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def check_order(self):
        if self.start_time >= self.end_time:
            raise ValueError("start_time must be before end_time")
        return self

class AvailabilityWindowOut(ORMModel):
    id: int
    weekday: int
    start_time: time
    end_time: time

class AvailabilityExceptionIn(BaseModel):
    exception_date: date
    is_closed: bool = True
    start_time: time | None = None
    end_time: time | None = None
    note: str | None = None

    @model_validator(mode="after")
    def validate_exception(self):
        if not self.is_closed and (self.start_time is None or self.end_time is None):
            raise ValueError("Custom opening hours require start_time and end_time")
        if self.start_time and self.end_time and self.start_time >= self.end_time:
            raise ValueError("start_time must be before end_time")
        return self

class BookingRulesIn(BaseModel):
    deposit_percent: int = Field(default=0, ge=0, le=100)
    min_notice_hours: int = Field(default=2, ge=0)
    max_advance_days: int = Field(default=60, gt=0)
    payment_window_minutes: int = Field(default=30, gt=0)
    cancellation_notice_hours: int = Field(default=24, ge=0)

class BookingRulesOut(ORMModel):
    id: int
    provider_id: int
    deposit_percent: int
    min_notice_hours: int
    max_advance_days: int
    payment_window_minutes: int
    cancellation_notice_hours: int
