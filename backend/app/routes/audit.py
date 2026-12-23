from fastapi import APIRouter, Depends
from sqlalchemy import select, cast, String
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_provider
from app.models.entities import Provider, AuditLog, Booking, Payment
from pydantic import BaseModel, ConfigDict
from datetime import datetime

router = APIRouter(tags=["Audit logs"])
class AuditLogOut(BaseModel):
    id: int
    action: str
    entity_type: str
    entity_id: str | None
    details: str | None
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

@router.get("/audit-logs", response_model=list[AuditLogOut])
def provider_audit_logs(db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    booking_ids = select(Booking.id).where(Booking.provider_id == provider.id)
    return db.scalars(select(AuditLog).where(
        ((AuditLog.actor_type == "provider") & (AuditLog.actor_id == provider.id)) |
        ((AuditLog.entity_type == "booking") & (AuditLog.entity_id.in_(select(cast(Booking.id, String)).where(Booking.provider_id == provider.id)))) |
        ((AuditLog.entity_type == "payment") & (AuditLog.entity_id.in_(select(cast(Payment.id, String)).where(Payment.booking_id.in_(booking_ids)))))
    ).order_by(AuditLog.created_at.desc()).limit(200)).all()
