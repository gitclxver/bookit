from datetime import datetime
from decimal import Decimal
from pydantic import BaseModel, Field
from app.schemas.common import ORMModel, Phone, Text

class PaymentMethodCreate(BaseModel):
    method_type: str = Field(pattern="^(EFT|DIRECT_DEPOSIT|EWALLET|EASYWALLET|MOBILE_WALLET|CASH)$")
    display_name: Text = Field(min_length=2, max_length=100)
    bank_name: Text | None = Field(default=None, max_length=100)
    account_holder: Text | None = Field(default=None, max_length=120)
    account_number: Text | None = Field(default=None, max_length=80)
    phone_number: Phone | None = Field(default=None, max_length=40)
    branch_code: Text | None = Field(default=None, max_length=40)
    instructions: Text | None = Field(default=None, max_length=5000)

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
    reference: Text | None = Field(default=None, max_length=120)
    proof_url: str | None = Field(default=None, max_length=2000, pattern=r"^https://[^\s]+$")

class CashChoiceOut(ORMModel):
    reference: str
    status: str
    pay_in_cash: bool

class CashPaymentIn(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    note: Text | None = Field(default=None, max_length=500)

class PaymentDecision(BaseModel):
    approved: bool
    provider_note: Text | None = Field(default=None, max_length=1000)

class PaymentOut(ORMModel):
    id: int
    booking_id: int
    payment_method_id: int | None
    amount: Decimal
    currency: str
    reference: str | None
    proof_url: str | None
    status: str
    provider_note: str | None
    refunded_amount: Decimal = Decimal("0.00")
    refund_note: str | None = None
    submitted_at: datetime
    verified_at: datetime | None = None

class PaymentMethodUpdate(BaseModel):
    method_type: str | None = Field(default=None, pattern="^(EFT|DIRECT_DEPOSIT|EWALLET|EASYWALLET|MOBILE_WALLET|CASH)$")
    display_name: Text | None = Field(default=None, min_length=2, max_length=100)
    bank_name: Text | None = Field(default=None, max_length=100)
    account_holder: Text | None = Field(default=None, max_length=120)
    account_number: Text | None = Field(default=None, max_length=80)
    phone_number: Phone | None = Field(default=None, max_length=40)
    branch_code: Text | None = Field(default=None, max_length=40)
    instructions: Text | None = Field(default=None, max_length=5000)
    is_active: bool | None = None
