from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import get_current_provider
from app.models.entities import Provider, Service
from app.schemas.service import ServiceCreate, ServiceUpdate, ServiceOut

router = APIRouter(tags=["Services"])

@router.post("/services", response_model=ServiceOut, status_code=201)
def create_service(payload: ServiceCreate, db: Session = Depends(get_db),
                   provider: Provider = Depends(get_current_provider)):
    service = Service(provider_id=provider.id, **payload.model_dump())
    db.add(service)
    db.commit()
    db.refresh(service)
    return service

@router.get("/services", response_model=list[ServiceOut])
def list_my_services(db: Session = Depends(get_db), provider: Provider = Depends(get_current_provider)):
    return db.scalars(select(Service).where(Service.provider_id == provider.id).order_by(Service.id)).all()

@router.patch("/services/{service_id}", response_model=ServiceOut)
def update_service(service_id: int, payload: ServiceUpdate, db: Session = Depends(get_db),
                   provider: Provider = Depends(get_current_provider)):
    service = db.scalar(select(Service).where(Service.id == service_id, Service.provider_id == provider.id))
    if not service:
        raise HTTPException(404, "Service not found.")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(service, key, value)
    db.commit()
    db.refresh(service)
    return service

@router.get("/public/providers/{username}/services", response_model=list[ServiceOut])
def public_services(username: str, db: Session = Depends(get_db)):
    provider = db.scalar(select(Provider).where(Provider.username == username, Provider.is_active.is_(True)))
    if not provider:
        raise HTTPException(404, "Provider not found.")
    return db.scalars(select(Service).where(Service.provider_id == provider.id, Service.is_active.is_(True))).all()
