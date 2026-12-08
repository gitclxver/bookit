from decimal import Decimal
from pydantic import BaseModel, Field
from app.schemas.common import ORMModel

class PaymentMethodCreate(BaseModel):
    method_type: str = Field(pattern="^(EFT|DIRECT_DEPOSIT|EWALLET|EASYWALLET|MOBILE_WALLET)$")
    display_name: str = Field(min_length=2, max_length=100)
    bank_name: str | None = None
    account_holder: str | None = None
    account_number: str | None = None
    phone_number: str | None = Field(default=None, max_length=40)
    branch_code: str | None = None
    instructions: str | None = None

class PaymentMethodOut(ORMModel):
    id: int
    method_type: str
    display_name: str
    bank_name: str | None
    account_holder: str | None
    account_number: str | None
    phone_number: str | None = None
    branch_code: str | None
    instructions: str | None
    is_active: bool

class PaymentMethodPublic(BaseModel):
    id: int
    method_type: str
    display_name: str
    bank_name: str | None
    account_holder: str | None
    account_number: str | None
    phone_number: str | None = None
    branch_code: str | None
    instructions: str | None

class PaymentSubmit(BaseModel):
    payment_method_id: int
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    reference: str | None = None
    proof_url: str | None = None

class PaymentDecision(BaseModel):
    approved: bool
    provider_note: str | None = None

class PaymentOut(ORMModel):
    id: int
    booking_id: int
    payment_method_id: int
    amount: Decimal
    currency: str
    reference: str | None
    proof_url: str | None
    status: str
    provider_note: str | None
    refunded_amount: Decimal = Decimal("0.00")
    refund_note: str | None = None

class PaymentMethodUpdate(BaseModel):
    method_type: str | None = Field(default=None, pattern="^(EFT|DIRECT_DEPOSIT|EWALLET|EASYWALLET|MOBILE_WALLET)$")
    display_name: str | None = Field(default=None, min_length=2, max_length=100)
    bank_name: str | None = None
    account_holder: str | None = None
    account_number: str | None = None
    phone_number: str | None = Field(default=None, max_length=40)
    branch_code: str | None = None
    instructions: str | None = None
    is_active: bool | None = None
