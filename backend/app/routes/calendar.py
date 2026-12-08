from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.entities import Booking, Provider
from app.services.email import build_ics_content

router = APIRouter(tags=["Calendar"])

@router.get("/public/bookings/{reference}/calendar.ics")
def booking_calendar_event(reference: str, db: Session = Depends(get_db)):
    booking = db.scalar(select(Booking).where(Booking.reference == reference))
    if not booking: raise HTTPException(404, "Booking not found")
    provider = db.get(Provider, booking.provider_id)
    content = build_ics_content(booking, provider)
    return Response(content=content, media_type="text/calendar; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="{booking.reference}.ics"'})
