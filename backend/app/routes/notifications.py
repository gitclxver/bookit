from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_provider, get_current_customer
from app.models.entities import Provider, Customer, Notification
from app.schemas.operations import NotificationOut

router = APIRouter(tags=["Notifications"])

@router.get("/notifications/provider", response_model=list[NotificationOut])
def provider_notifications(db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    return db.scalars(select(Notification).where(Notification.recipient_type == "provider", Notification.recipient_id == provider.id).order_by(Notification.created_at.desc()).limit(100)).all()

@router.get("/notifications/customer", response_model=list[NotificationOut])
def customer_notifications(db: Session = Depends(get_db), customer: Customer = Depends(get_current_customer)):
    return db.scalars(select(Notification).where(Notification.recipient_type == "customer", Notification.recipient_id == customer.id).order_by(Notification.created_at.desc()).limit(100)).all()

@router.patch("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    item = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.recipient_type == "provider", Notification.recipient_id == provider.id))
    if not item: raise HTTPException(404, "Notification not found")
    item.is_read = True; db.commit(); return {"id": item.id, "is_read": True}

@router.patch("/notifications/customer/{notification_id}/read")
def mark_customer_notification_read(notification_id: int, db: Session = Depends(get_db), customer: Customer = Depends(get_current_customer)):
    item = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.recipient_type == "customer", Notification.recipient_id == customer.id))
    if not item: raise HTTPException(404, "Notification not found")
    item.is_read = True; db.commit(); return {"id": item.id, "is_read": True}
