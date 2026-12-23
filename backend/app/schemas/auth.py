from pydantic import BaseModel, EmailStr, Field, field_validator
from app.schemas.common import ORMModel, Timezone

class ProviderRegister(BaseModel):
    business_name: str = Field(min_length=2, max_length=120)
    username: str = Field(min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$")
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=40)
    description: str | None = Field(default=None, max_length=5000)
    location: str | None = Field(default=None, max_length=180)
    timezone: Timezone = "Africa/Windhoek"
    currency: str = Field(default="NAD", min_length=3, max_length=3)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        return value.strip().lower()

class ProviderLogin(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)

class CustomerRegister(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=40)

class CustomerLogin(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)

class CustomerOut(ORMModel):
    email: str
    first_name: str
    last_name: str
    phone: str | None
    email_verified: bool
    awaiting_verification: bool

class CustomerUpdated(CustomerOut):
    access_token: str | None = None

class CustomerUpdate(BaseModel):
    first_name: str = Field(default="", min_length=1, max_length=80)
    last_name: str = Field(default="", min_length=1, max_length=80)
    phone: str | None = Field(default=None, max_length=40)
    email: EmailStr = ""
    new_password: str = Field(default="", min_length=8, max_length=128)
    current_password: str = Field(default="", max_length=128)

    @field_validator("first_name", "last_name", "phone", mode="before")
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

class EmailActionRequest(BaseModel):
    email: EmailStr
    role: str = Field(default="provider", pattern="^(provider|customer)$")

class VerifyEmailIn(BaseModel):
    token: str = Field(min_length=10, max_length=2000)

class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=10, max_length=2000)
    new_password: str = Field(min_length=8, max_length=128)
