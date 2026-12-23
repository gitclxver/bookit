from pydantic import BaseModel, EmailStr, Field, field_validator
from app.schemas.common import Email, Name, ORMModel, Password, Phone, Text, Timezone

class ProviderRegister(BaseModel):
    business_name: Text = Field(min_length=2, max_length=120)
    username: str = Field(min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$")
    email: Email
    password: Password = Field(min_length=8, max_length=128)
    phone: Phone | None = Field(default=None, max_length=40)
    description: Text | None = Field(default=None, max_length=5000)
    location: Text | None = Field(default=None, max_length=180)
    timezone: Timezone = "Africa/Windhoek"
    currency: str = Field(default="NAD", min_length=3, max_length=3, pattern="^[A-Za-z]{3}$")

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        return value.strip().lower()

class ProviderLogin(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)

class CustomerRegister(BaseModel):
    first_name: Name = Field(min_length=1, max_length=80)
    last_name: Name = Field(min_length=1, max_length=80)
    email: Email
    password: Password = Field(min_length=8, max_length=128)
    phone: Phone | None = Field(default=None, max_length=40)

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
    theme: str | None = None

class CustomerUpdated(CustomerOut):
    access_token: str | None = None

class CustomerUpdate(BaseModel):
    first_name: Name = Field(default="", min_length=1, max_length=80)
    last_name: Name = Field(default="", min_length=1, max_length=80)
    phone: Phone | None = Field(default=None, max_length=40)
    email: Email = ""
    new_password: Password = Field(default="", min_length=8, max_length=128)
    current_password: str = Field(default="", max_length=128)
    theme: str | None = Field(default=None, pattern="^(light|dark)$")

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
    new_password: Password = Field(min_length=8, max_length=128)
