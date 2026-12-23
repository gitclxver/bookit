from datetime import date, time
from decimal import Decimal
from pydantic import BaseModel, Field, model_validator
from app.schemas.common import LocalTime, ORMModel, Text

class AvailabilityWindowIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_time: LocalTime
    end_time: LocalTime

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
    start_time: LocalTime | None = None
    end_time: LocalTime | None = None
    note: Text | None = Field(default=None, max_length=255)

    @model_validator(mode="after")
    def validate_exception(self):
        if not self.is_closed and (self.start_time is None or self.end_time is None):
            raise ValueError("Custom opening hours require start_time and end_time")
        if self.start_time and self.end_time and self.start_time >= self.end_time:
            raise ValueError("start_time must be before end_time")
        return self

class BookingRulesIn(BaseModel):
    deposit_type: str = Field(default="PERCENT", pattern="^(PERCENT|FIXED)$")
    deposit_percent: int = Field(default=0, ge=0, le=100)
    deposit_amount: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    min_notice_hours: int = Field(default=2, ge=0, le=8760)
    max_advance_days: int = Field(default=60, gt=0, le=3650)
    payment_window_minutes: int = Field(default=30, gt=0, le=525600)
    cancellation_notice_hours: int = Field(default=24, ge=0, le=8760)

    @model_validator(mode="after")
    def _deposit_consistency(self):
        if self.deposit_type == "FIXED" and self.deposit_amount is None:
            raise ValueError("deposit_amount is required when deposit_type is FIXED.")
        return self


class BookingRulesOut(ORMModel):
    id: int
    provider_id: int
    deposit_type: str
    deposit_percent: int
    deposit_amount: Decimal | None
    min_notice_hours: int
    max_advance_days: int
    payment_window_minutes: int
    cancellation_notice_hours: int