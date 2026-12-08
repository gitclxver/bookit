from decimal import Decimal
from pydantic import BaseModel, Field, ConfigDict
from app.schemas.common import ORMModel

class ServiceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = None
    pricing_type: str = Field(pattern="^(FIXED|HOURLY)$")
    price: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    duration_minutes: int = Field(default=60, gt=0, le=1440)

class ServiceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = None
    pricing_type: str | None = Field(default=None, pattern="^(FIXED|HOURLY)$")
    price: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    duration_minutes: int | None = Field(default=None, gt=0, le=1440)
    is_active: bool | None = None

class ServiceOut(ORMModel):
    id: int
    provider_id: int
    name: str
    description: str | None
    pricing_type: str
    price: Decimal
    duration_minutes: int
    is_active: bool
