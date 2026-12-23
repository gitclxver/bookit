from decimal import Decimal
from pydantic import BaseModel, Field, model_validator
from app.schemas.common import ORMModel, Text

class BookingRuleIn(BaseModel):
    deposit_type: str | None = Field(default=None, pattern="^(PERCENT|FIXED)$")
    deposit_percent: int | None = Field(default=None, ge=0, le=100)
    deposit_amount: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    min_notice_hours: int | None = Field(default=None, ge=0, le=8760)
    max_advance_days: int | None = Field(default=None, gt=0, le=3650)
    payment_window_minutes: int | None = Field(default=None, gt=0, le=525600)
    cancellation_notice_hours: int | None = Field(default=None, ge=0, le=8760)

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


class DiscountIn(BaseModel):
    name: Text = Field(min_length=2, max_length=80)
    kind: str = Field(pattern="^(GROUP|SESSIONS)$")
    service_id: int | None = None
    min_quantity: int = Field(ge=2, le=100)
    max_quantity: int = Field(ge=2, le=100)
    percent: int = Field(ge=1, le=90)
    is_active: bool = True

    @model_validator(mode="after")
    def _quantities(self):
        if self.max_quantity < self.min_quantity:
            raise ValueError("The largest number must not be smaller than the number that earns the discount.")
        if self.kind == "SESSIONS" and self.max_quantity > 12:
            raise ValueError("Customers can book up to 12 sessions at once.")
        return self

class DiscountOut(ORMModel):
    id: int
    name: str
    kind: str
    service_id: int | None
    min_quantity: int
    max_quantity: int
    percent: int
    is_active: bool


class ServiceCreate(BaseModel):
    name: Text = Field(min_length=2, max_length=120)
    description: Text | None = Field(default=None, max_length=5000)
    pricing_type: str = Field(pattern="^(FIXED|HOURLY)$")
    price: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    duration_minutes: int = Field(default=60, gt=0, le=1440)
    duration_step_minutes: int = Field(default=30, ge=5, le=1440)
    flexible_duration: bool | None = None
    max_duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    rule_override: BookingRuleIn | None = None

class ServiceUpdate(BaseModel):
    name: Text | None = Field(default=None, min_length=2, max_length=120)
    description: Text | None = Field(default=None, max_length=5000)
    pricing_type: str | None = Field(default=None, pattern="^(FIXED|HOURLY)$")
    price: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    duration_step_minutes: int | None = Field(default=None, ge=5, le=1440)
    flexible_duration: bool | None = None
    max_duration_minutes: int | None = Field(default=None, gt=0, le=1440)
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
    duration_step_minutes: int
    flexible_duration: bool
    max_duration_minutes: int | None
    is_active: bool
    rule_override: BookingRuleOut | None = None
    resolved_deposit: Decimal | None = None
    discounts: list[DiscountOut] = []
