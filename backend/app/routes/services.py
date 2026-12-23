from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_provider
from app.models.entities import BookingRule, Discount, Provider, Service
from app.schemas.service import DiscountIn, DiscountOut, ServiceCreate, ServiceUpdate, ServiceOut

router = APIRouter(tags=["Services"])

def _apply_rule_override(db: Session, service: Service, payload: ServiceUpdate) -> None:
    if payload.clear_rule_override:
        if service.rule_override is not None:
            db.delete(service.rule_override)
            service.rule_override = None
        return

    if payload.rule_override is None:
        return  # nothing to change

    data = payload.rule_override.model_dump(exclude_unset=True, exclude_none=True)

    if service.rule_override is None:

        deposit_type = data.get("deposit_type", "PERCENT")
        if deposit_type == "FIXED" and data.get("deposit_amount") is None:
            raise HTTPException(
                422, "deposit_amount is required when deposit_type is FIXED."
            )
        if deposit_type == "PERCENT":
            data.setdefault("deposit_percent", 0)

        service.rule_override = BookingRule(
            provider_id=service.provider_id,
            service_id=service.id,
            deposit_type=deposit_type,
            **{k: v for k, v in data.items() if k != "deposit_type"},
        )
        db.add(service.rule_override)
        return

    for key, value in data.items():
        setattr(service.rule_override, key, value)

    if (
        service.rule_override.deposit_type == "FIXED"
        and service.rule_override.deposit_amount is None
    ):
        raise HTTPException(
            422, "deposit_amount is required when deposit_type is FIXED."
        )


def _check_duration(service: Service) -> None:
    if not service.flexible_duration:
        return
    longest = service.max_duration_minutes
    if longest is None:
        if service.pricing_type == "FIXED":
            raise HTTPException(422, "Set the longest booking, because the price stays the same.")
    elif longest < service.duration_minutes:
        raise HTTPException(422, "The longest booking can't be shorter than the usual length.")


def _decorate(service: Service) -> Service:
    """Attach the computed resolved_deposit so Pydantic emits it on ServiceOut."""
    rules = service.effective_rules
    service.resolved_deposit = (  # type: ignore[attr-defined]
        rules.resolved_deposit(service.price) if rules else None
    )
    return service


@router.post("/services", response_model=ServiceOut, status_code=201)
def create_service(
    payload: ServiceCreate,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    data = payload.model_dump(exclude={"rule_override"})
    if data["flexible_duration"] is None:
        data["flexible_duration"] = payload.pricing_type == "HOURLY"
    service = Service(provider_id=provider.id, **data)
    _check_duration(service)

    if payload.rule_override is not None:
        override_data = payload.rule_override.model_dump(exclude_none=True)
        deposit_type = override_data.get("deposit_type", "PERCENT")
        if deposit_type == "FIXED" and override_data.get("deposit_amount") is None:
            raise HTTPException(
                422, "deposit_amount is required when deposit_type is FIXED."
            )
        service.rule_override = BookingRule(
            provider_id=provider.id,
            deposit_type=deposit_type,
            **{k: v for k, v in override_data.items() if k != "deposit_type"},
        )

    db.add(service)
    db.commit()
    db.refresh(service)
    return _decorate(service)


@router.get("/services", response_model=list[ServiceOut])
def list_my_services(
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    services = db.scalars(
        select(Service).where(Service.provider_id == provider.id).order_by(Service.id)
    ).all()
    return [_decorate(s) for s in services]


@router.patch("/services/{service_id}", response_model=ServiceOut)
def update_service(
    service_id: int,
    payload: ServiceUpdate,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    service = db.scalar(
        select(Service).where(Service.id == service_id, Service.provider_id == provider.id)
    )
    if not service:
        raise HTTPException(404, "Service not found.")

    scalar_fields = payload.model_dump(
        exclude_unset=True, exclude={"rule_override", "clear_rule_override"}
    )
    if scalar_fields.get("flexible_duration", True) is None:
        del scalar_fields["flexible_duration"]
    for key, value in scalar_fields.items():
        setattr(service, key, value)
    if scalar_fields.keys() - {"is_active"}:
        _check_duration(service)

    _apply_rule_override(db, service, payload)

    db.commit()
    db.refresh(service)
    return _decorate(service)


@router.delete("/services/{service_id}/rule-override", status_code=204)
def clear_rule_override(
    service_id: int,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    """Convenience endpoint — equivalent to PATCH with clear_rule_override=true."""
    service = db.scalar(
        select(Service).where(Service.id == service_id, Service.provider_id == provider.id)
    )
    if not service:
        raise HTTPException(404, "Service not found.")
    if service.rule_override is not None:
        db.delete(service.rule_override)
        db.commit()


def _check_discount_service(db: Session, provider: Provider, service_id: int | None) -> None:
    if service_id is not None and not db.scalar(
        select(Service.id).where(Service.id == service_id, Service.provider_id == provider.id)
    ):
        raise HTTPException(404, "Service not found.")


def _own_discount(db: Session, provider: Provider, discount_id: int) -> Discount:
    discount = db.scalar(
        select(Discount).where(Discount.id == discount_id, Discount.provider_id == provider.id)
    )
    if not discount:
        raise HTTPException(404, "Discount not found.")
    return discount


@router.get("/discounts", response_model=list[DiscountOut])
def list_discounts(
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    return db.scalars(
        select(Discount).where(Discount.provider_id == provider.id).order_by(Discount.id)
    ).all()


@router.post("/discounts", response_model=DiscountOut, status_code=201)
def create_discount(
    payload: DiscountIn,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    _check_discount_service(db, provider, payload.service_id)
    discount = Discount(provider_id=provider.id, **payload.model_dump())
    db.add(discount)
    db.commit()
    db.refresh(discount)
    return discount


@router.put("/discounts/{discount_id}", response_model=DiscountOut)
def update_discount(
    discount_id: int,
    payload: DiscountIn,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    discount = _own_discount(db, provider, discount_id)
    _check_discount_service(db, provider, payload.service_id)
    for key, value in payload.model_dump().items():
        setattr(discount, key, value)
    db.commit()
    db.refresh(discount)
    return discount


@router.delete("/discounts/{discount_id}", status_code=204)
def delete_discount(
    discount_id: int,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    db.delete(_own_discount(db, provider, discount_id))
    db.commit()


@router.get("/public/providers/{username}/services", response_model=list[ServiceOut])
def public_services(username: str, db: Session = Depends(get_db)):
    provider = db.scalar(
        select(Provider).where(Provider.username == username, Provider.is_active.is_(True))
    )
    if not provider:
        raise HTTPException(404, "Provider not found.")
    services = db.scalars(
        select(Service).where(Service.provider_id == provider.id, Service.is_active.is_(True))
    ).all()
    return [_decorate(s) for s in services]