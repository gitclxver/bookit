import hmac
import re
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


def owns_booking(db, customer: Customer, booking: Booking) -> bool:
    return bool(db.scalar(select(Customer.id).where(Customer.id == booking.customer_id, Customer.id.in_(owned_customer_ids(customer)))))


def contact_matches(booking: Booking, contact: str) -> bool:
    booking = booking.series or booking
    customer, contact = booking.customer, contact.strip().lower()
    has_account = bool(customer.password_hash)
    if "@" in contact:
        emails = {customer.email} if has_account else {customer.email, booking.contact_email}
        return any(hmac.compare_digest(contact.encode(), email.strip().lower().encode()) for email in emails if email)
    typed, saved = (re.sub(r"\D", "", value or "") for value in (contact, customer.phone))
    return not has_account and min(len(typed), len(saved)) >= 8 and hmac.compare_digest(typed[-8:], saved[-8:])


def booking_email(booking: Booking, customer: Customer | None) -> str | None:
    if customer and customer.password_hash:
        return customer.email
    booking = booking.series or booking
    return booking.contact_email if booking.contact_email_verified else None
