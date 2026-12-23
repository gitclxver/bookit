from datetime import date, datetime, timedelta, timezone
from typing import Annotated
from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_provider
from app.models.entities import Provider, AvailabilityWindow, AvailabilityException, Booking, BookingRule
from app.schemas.availability import (
    AvailabilityWindowIn, AvailabilityWindowOut, AvailabilityExceptionIn,
    BookingRulesIn, BookingRulesOut
)
from app.services.booking_service import BLOCKING_STATUSES

router = APIRouter(tags=["Availability and booking rules"])

@router.get("/availability", response_model=list[AvailabilityWindowOut])
def get_availability(db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    return db.scalars(select(AvailabilityWindow).where(AvailabilityWindow.provider_id == provider.id)
                      .order_by(AvailabilityWindow.weekday, AvailabilityWindow.start_time)).all()

@router.put("/availability", response_model=list[AvailabilityWindowOut])
def replace_availability(payload: Annotated[list[AvailabilityWindowIn], Body(max_length=100)], db: Session = Depends(get_db),
                         provider: Provider = Depends(get_current_provider)):
    grouped = {}
    for item in payload:
        grouped.setdefault(item.weekday, []).append(item)
    for day, windows in grouped.items():
        windows.sort(key=lambda x: x.start_time)
        for previous, current in zip(windows, windows[1:]):
            if current.start_time < previous.end_time:
                raise HTTPException(400, f"Availability windows overlap on weekday {day}.")
    db.query(AvailabilityWindow).filter(AvailabilityWindow.provider_id == provider.id).delete()
    rows = [AvailabilityWindow(provider_id=provider.id, **item.model_dump()) for item in payload]
    db.add_all(rows)
    db.commit()
    return db.scalars(select(AvailabilityWindow).where(AvailabilityWindow.provider_id == provider.id)
                      .order_by(AvailabilityWindow.weekday, AvailabilityWindow.start_time)).all()

@router.post("/availability/exceptions", status_code=201)
def add_availability_exception(payload: AvailabilityExceptionIn, db: Session = Depends(get_db),
                               provider: Provider = Depends(get_current_provider)):
    db.query(AvailabilityException).filter(
        AvailabilityException.provider_id == provider.id,
        AvailabilityException.exception_date == payload.exception_date,
    ).delete()
    row = AvailabilityException(provider_id=provider.id, **payload.model_dump())
    db.add(row)
    db.commit()
    db.refresh(row)
    return row

@router.delete("/availability/exceptions/{exception_date}", status_code=204)
def remove_availability_exception(exception_date: date, db: Session = Depends(get_db),
                                  provider: Provider = Depends(get_current_provider)):
    db.query(AvailabilityException).filter(
        AvailabilityException.provider_id == provider.id,
        AvailabilityException.exception_date == exception_date,
    ).delete()
    db.commit()

@router.get("/public/providers/{username}/availability")
def public_availability(username: str, from_date: date, days: int = 14, db: Session = Depends(get_db)):
    if days < 1 or days > 60:
        raise HTTPException(400, "days must be between 1 and 60.")
    if from_date.year > 9000:
        raise HTTPException(400, "from_date is out of range.")
    provider = db.scalar(select(Provider).where(Provider.username == username, Provider.is_active.is_(True)))
    if not provider:
        raise HTTPException(404, "Provider not found.")
    windows = db.scalars(select(AvailabilityWindow).where(AvailabilityWindow.provider_id == provider.id)).all()
    end_date = from_date + timedelta(days=days)
    exceptions = db.scalars(select(AvailabilityException).where(
        AvailabilityException.provider_id == provider.id,
        AvailabilityException.exception_date >= from_date,
        AvailabilityException.exception_date < end_date
    )).all()
    now = datetime.now(timezone.utc)
    bookings = db.scalars(select(Booking).where(
        Booking.provider_id == provider.id,
        Booking.date >= from_date,
        Booking.date < end_date,
        Booking.status.in_(BLOCKING_STATUSES)
    )).all()
    busy = []
    for b in bookings:
        if b.status == "PENDING_PAYMENT" and b.expires_at:
            expiry = b.expires_at if b.expires_at.tzinfo else b.expires_at.replace(tzinfo=timezone.utc)
            if expiry <= now:
                continue
        busy.append({
            "date": b.date,
            "start_time": b.start_time,
            "duration_minutes": b.duration_minutes,
        })
    return {
        "weekly": [{"weekday": w.weekday, "start_time": w.start_time, "end_time": w.end_time} for w in windows],
        "exceptions": [{"date": e.exception_date, "is_closed": e.is_closed,
                         "start_time": e.start_time, "end_time": e.end_time, "note": e.note} for e in exceptions],
        "busy": busy,
    }

