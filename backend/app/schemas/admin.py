from datetime import date, datetime, time
from decimal import Decimal
from pydantic import BaseModel, EmailStr, Field
from app.schemas.common import Email, Name, ORMModel, Password


class AdminLogin(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class AdminCreate(BaseModel):
    name: Name = Field(min_length=2, max_length=120)
    email: Email
    password: Password = Field(min_length=12, max_length=128)
    is_super: bool = False


class AdminOut(ORMModel):
    id: int
    name: str
    email: str
    is_super: bool
    is_active: bool
    created_at: datetime


class SetPasswordIn(BaseModel):
    password: Password = Field(min_length=8, max_length=128)


class AdminUserOut(BaseModel):
    id: int
    name: str
    username: str | None
    email: str | None
    phone: str | None
    email_verified: bool
    is_active: bool
    created_at: datetime


class AdminUserPage(BaseModel):
    items: list[AdminUserOut]
    total: int


class AdminBookingOut(BaseModel):
    id: int
    provider_name: str
    customer_name: str
    service_name: str
    date: date
    start_time: time
    duration_minutes: int
    currency: str
    total_price: Decimal
    status: str
    payment_status: str
    created_at: datetime


class AdminBookingPage(BaseModel):
    items: list[AdminBookingOut]
    total: int
