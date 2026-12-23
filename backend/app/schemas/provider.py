import re
from urllib.parse import urlsplit
from pydantic import BaseModel, Field, field_validator
from app.schemas.common import Email, ORMModel, Phone, Text, Timezone

class ProviderUpdate(BaseModel):
    business_name: Text | None = Field(default=None, min_length=2, max_length=120)
    username: str | None = Field(default=None, min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$")
    email: Email | None = None
    current_password: str | None = Field(default=None, max_length=128)
    phone: Phone | None = Field(default=None, max_length=40)
    description: Text | None = Field(default=None, max_length=5000)
    location: Text | None = Field(default=None, max_length=180)
    maps_url: str | None = Field(default=None, max_length=500)
    timezone: Timezone | None = None
    currency: str | None = Field(default=None, min_length=3, max_length=3, pattern="^[A-Za-z]{3}$")
    theme: str | None = Field(default=None, pattern="^(light|dark)$")

    @field_validator("maps_url")
    @classmethod
    def only_google_maps(cls, value: str | None) -> str | None:
        value = (value or "").strip()
        if not value:
            return None
        try:
            url = urlsplit(value)
            host, path = (url.hostname or "").lower(), url.path
            plain = url.scheme == "https" and not url.username and url.port in {None, 443}
        except ValueError:
            plain, host, path = False, "", ""
        google = re.fullmatch(r"(www\.|maps\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2})", host)
        allowed = (
            host == "maps.app.goo.gl"
            or (host == "goo.gl" and path.startswith("/maps/"))
            or (google and (host.startswith("maps.") or re.match(r"/maps(/|$)", path)))
        )
        if not plain or not allowed or re.search(r"[\s\\]", value):
            raise ValueError("Paste a Google Maps link, such as https://maps.app.goo.gl/...")
        return value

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

class ProviderCard(ORMModel):
    business_name: str
    username: str
    description: str | None
    location: str | None

class ProviderPage(BaseModel):
    items: list[ProviderCard]
    total: int

class ProviderOut(ORMModel):
    id: int
    business_name: str
    username: str
    email: str
    phone: str | None
    description: str | None
    location: str | None
    maps_url: str | None
    timezone: str
    currency: str
    email_verified: bool = False
    awaiting_verification: bool = False
    theme: str | None = None
    is_active: bool
