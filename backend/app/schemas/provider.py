from pydantic import BaseModel, EmailStr, Field, field_validator
from app.schemas.common import ORMModel

class ProviderUpdate(BaseModel):
    business_name: str | None = Field(default=None, min_length=2, max_length=120)
    username: str | None = Field(default=None, min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$")
    email: EmailStr | None = None
    phone: str | None = None
    description: str | None = None
    location: str | None = None
    timezone: str | None = None
    currency: str | None = Field(default=None, min_length=3, max_length=3)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip().lower()

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return str(value).strip().lower()

class ProviderOut(ORMModel):
    id: int
    business_name: str
    username: str
    email: str
    phone: str | None
    description: str | None
    location: str | None
    timezone: str
    currency: str
    email_verified: bool = False
    is_active: bool
