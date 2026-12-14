from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from app.database import get_db
from app.dependencies import get_current_provider
from app.models.entities import Provider, BookingRule, Payment, PaymentMethod
from app.schemas.availability import BookingRulesIn, BookingRulesOut
from app.schemas.payment import PaymentMethodCreate, PaymentMethodUpdate, PaymentMethodOut

router = APIRouter(tags=["Provider configuration"])

def _default_rule_query(provider_id: int):
    return select(BookingRule).where(
        BookingRule.provider_id == provider_id,
        BookingRule.service_id.is_(None),
    )


@router.get("/booking-rules", response_model=BookingRulesOut)
def read_rules(
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    rules = db.scalar(_default_rule_query(provider.id))
    if not rules:
        rules = BookingRule(
            provider_id=provider.id,
            service_id=None,
            deposit_type="PERCENT",
            deposit_percent=0,
            deposit_amount=None,
            min_notice_hours=2,
            max_advance_days=60,
            payment_window_minutes=30,
            cancellation_notice_hours=24,
        )
        db.add(rules)
        db.commit()
        db.refresh(rules)
    return rules


@router.put("/booking-rules", response_model=BookingRulesOut)
def write_rules(
    payload: BookingRulesIn,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    rules = db.scalar(_default_rule_query(provider.id))
    if not rules:
        rules = BookingRule(provider_id=provider.id, service_id=None)
        db.add(rules)

    data = payload.model_dump()

    # Normalise the inactive column so the check constraint always holds:
    #   PERCENT -> deposit_amount = NULL (ignored for percent mode)
    #   FIXED   -> deposit_percent = 0    (stays in 0..100 range)
    if data["deposit_type"] == "FIXED":
        data["deposit_percent"] = 0
    else:
        data["deposit_amount"] = None

    for key, value in data.items():
        setattr(rules, key, value)

    db.commit()
    db.refresh(rules)
    return rules


@router.post("/payment-methods", response_model=PaymentMethodOut, status_code=201)
def add_payment_method(
    payload: PaymentMethodCreate,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    method = PaymentMethod(provider_id=provider.id, **payload.model_dump())
    db.add(method)
    db.commit()
    db.refresh(method)
    return method


@router.get("/payment-methods", response_model=list[PaymentMethodOut])
def my_payment_methods(
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    return db.scalars(
        select(PaymentMethod)
        .where(PaymentMethod.provider_id == provider.id, PaymentMethod.is_deleted.is_(False))
        .order_by(PaymentMethod.id)
    ).all()


@router.patch("/payment-methods/{method_id}", response_model=PaymentMethodOut)
def update_payment_method(
    method_id: int,
    payload: PaymentMethodUpdate,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    method = db.scalar(
        select(PaymentMethod).where(
            PaymentMethod.id == method_id,
            PaymentMethod.provider_id == provider.id,
            PaymentMethod.is_deleted.is_(False),
        )
    )
    if not method:
        raise HTTPException(404, "Payment method not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(method, key, value)
    db.commit()
    db.refresh(method)
    return method


@router.patch("/payment-methods/{method_id}/active")
def toggle_payment_method(
    method_id: int,
    active: bool,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    method = db.scalar(
        select(PaymentMethod).where(
            PaymentMethod.id == method_id,
            PaymentMethod.provider_id == provider.id,
            PaymentMethod.is_deleted.is_(False),
        )
    )
    if not method:
        raise HTTPException(404, "Payment method not found")
    method.is_active = active
    db.commit()
    return {"id": method.id, "is_active": method.is_active}


@router.delete("/payment-methods/{method_id}", status_code=204)
def delete_payment_method(
    method_id: int,
    db: Session = Depends(get_db),
    provider: Provider = Depends(get_current_provider),
):
    method = db.scalar(
        select(PaymentMethod).where(
            PaymentMethod.id == method_id,
            PaymentMethod.provider_id == provider.id,
            PaymentMethod.is_deleted.is_(False),
        )
    )
    if not method:
        raise HTTPException(404, "Payment method not found")
    referenced = db.scalar(
        select(Payment.id).where(Payment.payment_method_id == method.id).limit(1)
    )
    if referenced is not None:
        # Preserve foreign-key integrity for historical payments while hiding
        # from management & checkout.
        method.is_active = False
        method.is_deleted = True
    else:
        db.delete(method)
    db.commit()
    return None