from sqlalchemy import and_, func, or_, select
from app.models.entities import Booking, Customer


def owned_customer_ids(customer: Customer):
    conditions = [Customer.id == customer.id]
    if customer.email and customer.email_verified:
        conditions.append(
            and_(
                Customer.password_hash.is_(None),
                func.lower(Customer.email) == customer.email.lower(),
            )
        )
    return select(Customer.id).where(or_(*conditions))


def booking_email(booking: Booking, customer: Customer | None) -> str | None:
    if customer and customer.password_hash:
        return customer.email
    booking = booking.series or booking
    return booking.contact_email if booking.contact_email_verified else None
