from pydantic import BaseModel, EmailStr, Field, field_validator

class ProviderRegister(BaseModel):
    business_name: str = Field(min_length=2, max_length=120)
    username: str = Field(min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$")
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = None
    description: str | None = None
    location: str | None = None
    timezone: str = "Africa/Windhoek"
    currency: str = Field(default="NAD", min_length=3, max_length=3)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        return value.strip().lower()

class ProviderLogin(BaseModel):
    email: EmailStr
    password: str

class CustomerRegister(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = None

class CustomerLogin(BaseModel):
    email: EmailStr
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

class EmailActionRequest(BaseModel):
    email: EmailStr
    role: str = Field(default="provider", pattern="^(provider|customer)$")

class VerifyEmailIn(BaseModel):
    token: str = Field(min_length=10)

class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=10)
    new_password: str = Field(min_length=8, max_length=128)
