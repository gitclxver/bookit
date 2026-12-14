from decimal import Decimal
from pydantic import BaseModel, Field, model_validator
from app.schemas.common import ORMModel

class BookingRuleIn(BaseModel):
    deposit_type: str | None = Field(default=None, pattern="^(PERCENT|FIXED)$")
    deposit_percent: int | None = Field(default=None, ge=0, le=100)
    deposit_amount: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    min_notice_hours: int | None = Field(default=None, ge=0)
    max_advance_days: int | None = Field(default=None, gt=0)
    payment_window_minutes: int | None = Field(default=None, gt=0)
    cancellation_notice_hours: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def _deposit_consistency(self):
        if self.deposit_type == "FIXED" and self.deposit_amount is None:
            raise ValueError("deposit_amount is required when deposit_type is FIXED.")
        if self.deposit_type == "PERCENT" and self.deposit_amount is not None and self.deposit_percent is None:
            raise ValueError("deposit_percent is required when deposit_type is PERCENT.")
        return self

class BookingRuleOut(ORMModel):
    id: int
    deposit_type: str
    deposit_percent: int
    deposit_amount: Decimal | None
    min_notice_hours: int
    max_advance_days: int
    payment_window_minutes: int
    cancellation_notice_hours: int


class ServiceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = None
    pricing_type: str = Field(pattern="^(FIXED|HOURLY)$")
    price: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    duration_minutes: int = Field(default=60, gt=0, le=1440)
    rule_override: BookingRuleIn | None = None

class ServiceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = None
    pricing_type: str | None = Field(default=None, pattern="^(FIXED|HOURLY)$")
    price: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    is_active: bool | None = None
    rule_override: BookingRuleIn | None = None
    clear_rule_override: bool = False

class ServiceOut(ORMModel):
    id: int
    provider_id: int
    name: str
    description: str | None
    pricing_type: str
    price: Decimal
    duration_minutes: int
    is_active: bool
    rule_override: BookingRuleOut | None = None
    resolved_deposit: Decimal | None = None