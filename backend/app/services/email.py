from datetime import datetime, timedelta
from email.message import EmailMessage
import logging
import os
import smtplib
import threading
import time
from urllib.parse import quote
from zoneinfo import ZoneInfo
import httpx
from app.security import IS_PRODUCTION, create_calendar_key

logger = logging.getLogger(__name__)

EMAILJS_ENDPOINT = "https://api.emailjs.com/api/v1.0/email/send"
_rate_lock = threading.Lock()
_last_emailjs_send = 0.0
_MIN_INTERVAL_SECONDS = 1.1


def _ics_escape(value: str) -> str:
    return (
        value.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r", "")
        .replace("\n", "\\n")
    )


def _ics_event(booking, provider) -> list[str]:
    tz = ZoneInfo(provider.timezone)
    start = datetime.combine(booking.date, booking.start_time).replace(tzinfo=tz)
    end = start + timedelta(minutes=booking.duration_minutes)
    start_utc = start.astimezone(ZoneInfo("UTC")).strftime("%Y%m%dT%H%M%SZ")
    end_utc = end.astimezone(ZoneInfo("UTC")).strftime("%Y%m%dT%H%M%SZ")
    now_utc = datetime.utcnow().strftime("%Y%m%dT%H%M%SZ")
    summary = _ics_escape(f"{booking.service_name} - {provider.business_name}")
    description = _ics_escape(
        f"Booking reference: {booking.reference}\nStatus: {booking.status}"
    )
    return [
        "BEGIN:VEVENT",
        f"UID:{booking.reference}@bookit",
        f"DTSTAMP:{now_utc}",
        f"DTSTART:{start_utc}",
        f"DTEND:{end_utc}",
        f"SUMMARY:{summary}",
        f"DESCRIPTION:{description}",
        "END:VEVENT",
    ]


def build_ics_content(booking, provider) -> str:
    later = [s for s in booking.sessions if s.status not in {"CANCELLED", "REJECTED"}]
    events = [line for item in [booking, *later] for line in _ics_event(item, provider)]
    return "\r\n".join(
        [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//BookIt//Booking Calendar//EN",
            "CALSCALE:GREGORIAN",
            *events,
            "END:VCALENDAR",
            "",
        ]
    )


def build_google_calendar_url(booking, provider) -> str:
    tz = ZoneInfo(provider.timezone)
    start = datetime.combine(booking.date, booking.start_time).replace(tzinfo=tz)
    end = start + timedelta(minutes=booking.duration_minutes)
    start_utc = start.astimezone(ZoneInfo("UTC")).strftime("%Y%m%dT%H%M%SZ")
    end_utc = end.astimezone(ZoneInfo("UTC")).strftime("%Y%m%dT%H%M%SZ")
    text = quote(f"{booking.service_name} - {provider.business_name}")
    details = quote(
        f"Booking reference: {booking.reference}\nStatus: {booking.status}"
    )
    location = quote(provider.location or "")
    return (
        "https://calendar.google.com/calendar/render?action=TEMPLATE"
        f"&text={text}&dates={start_utc}/{end_utc}&details={details}&location={location}"
    )


def _app_name() -> str:
    return os.getenv("APP_NAME", "BookIT")


def _app_url() -> str:
    return (
        os.getenv("APP_URL")
        or os.getenv("FRONTEND_URL")
        or "http://localhost:3000"
    ).rstrip("/")


def _api_origin() -> str:
    return os.getenv("API_PUBLIC_URL", "http://127.0.0.1:8000").rstrip("/")


def _support_email() -> str:
    return os.getenv("SUPPORT_EMAIL", "")


def is_test_address(email: str) -> bool:
    domain = email.rsplit("@", 1)[-1].strip().lower()
    return any(
        domain == name or domain.endswith(f".{name}")
        for name in ("example.com", "example.org", "example.net", "example", "test")
    )


def skips_verification(email: str) -> bool:
    enabled = os.getenv("AUTO_VERIFY_TEST_EMAILS", "").strip().lower() == "true"
    return enabled and not IS_PRODUCTION and is_test_address(email)


def send_email(to_address: str, subject: str, body: str) -> bool:
    if is_test_address(to_address):
        return True
    host = os.getenv("SMTP_HOST")
    username = os.getenv("SMTP_USERNAME")
    password = os.getenv("SMTP_PASSWORD")
    sender = os.getenv("SMTP_FROM")
    if not all((host, username, password, sender)):
        return False
    message = EmailMessage()
    message["From"] = sender
    message["To"] = to_address
    message["Subject"] = subject
    message.set_content(body)
    port = int(os.getenv("SMTP_PORT", "587"))
    try:
        with smtplib.SMTP(host, port, timeout=15) as server:
            server.starttls()
            server.login(username, password)
            server.send_message(message)
        return True
    except Exception:
        logger.exception("SMTP delivery failed for %s", to_address)
        return False


def send_emailjs_template(template_id: str | None, template_params: dict) -> bool:
    global _last_emailjs_send
    if is_test_address(str(template_params.get("to_email") or "")):
        logger.info("Skipped an email to a test address.")
        return True
    service_id = os.getenv("EMAILJS_SERVICE_ID")
    public_key = os.getenv("EMAILJS_PUBLIC_KEY")
    private_key = os.getenv("EMAILJS_PRIVATE_KEY")
    if not service_id or not public_key or not template_id:
        return False

    payload: dict = {
        "service_id": service_id,
        "template_id": template_id,
        "user_id": public_key,
        "template_params": template_params,
    }
    if private_key:
        payload["accessToken"] = private_key

    try:
        with _rate_lock:
            now = time.monotonic()
            elapsed = now - _last_emailjs_send
            if elapsed < _MIN_INTERVAL_SECONDS:
                time.sleep(_MIN_INTERVAL_SECONDS - elapsed)
            response = httpx.post(EMAILJS_ENDPOINT, json=payload, timeout=15.0)
            _last_emailjs_send = time.monotonic()
        if response.status_code >= 400:
            logger.warning(
                "EmailJS template %s returned %s: %s",
                template_id,
                response.status_code,
                response.text,
            )
            return False
        return True
    except Exception:
        logger.exception("EmailJS delivery failed for template %s", template_id)
        return False


def _account_template_id() -> str | None:
    return os.getenv("EMAILJS_ACCOUNT_TEMPLATE_ID") or os.getenv("EMAILJS_TEMPLATE_VERIFY")


def _booking_template_id() -> str | None:
    return os.getenv("EMAILJS_BOOKING_TEMPLATE_ID") or os.getenv("EMAILJS_TEMPLATE_BOOKING_CLIENT")


def send_verification_email(
    to_email: str, recipient_name: str, role: str, token: str
) -> None:
    try:
        app_url = _app_url()
        app_name = _app_name()
        verify_url = f"{app_url}/verify-email?token={quote(token)}"
        sent = send_emailjs_template(
            _account_template_id(),
            {
                "app_name": app_name,
                "app_url": app_url,
                "support_email": _support_email(),
                "to_email": to_email,
                "to_name": recipient_name,
                "user_name": recipient_name,
                "account_role": role.capitalize(),
                "is_provider": role == "provider",
                "is_customer": role == "customer",
                "is_verification": True,
                "is_welcome": False,
                "is_password_reset": False,
                "action_url": verify_url,
                "verify_url": verify_url,
                "reset_url": "",
                "dashboard_url": f"{app_url}/dashboard" if role == "provider" else f"{app_url}/profile",
                "subject": f"Confirm your {app_name} email address",
                "headline": "Confirm your email address",
                "message": f"Please confirm your email address for your {role} account on {app_name}. This link expires in 7 days.",
                "cta_label": "Verify email",
                "expiry_text": "7 days",
            },
        )
        if not sent:
            sent = send_email(
                to_email,
                f"Confirm your {app_name} email address",
                f"Hi {recipient_name},\n\nConfirm your {role} email address by visiting:\n{verify_url}\n\nThis link expires in 7 days.\n",
            )
        if not sent:
            logger.error("Verification email was not delivered; check the EMAILJS_* or SMTP_* settings.")
    except Exception:
        logger.exception("Failed sending verification email to %s", to_email)


def send_booking_email_confirmation(
    *,
    to_email: str,
    recipient_name: str,
    provider_name: str,
    booking_reference: str,
    service_name: str,
    booking_date: str,
    start_time: str,
    token: str,
) -> None:
    try:
        app_url = _app_url()
        app_name = _app_name()
        booking_url = f"{app_url}/book/checkout/{quote(booking_reference)}"
        verify_url = f"{booking_url}?confirm={quote(token)}"
        subject = f"Confirm your email for booking {booking_reference}"
        message = (
            f"Your {service_name} booking with {provider_name} is reserved for "
            f"{booking_date} at {start_time}. Confirm this email address to get updates "
            "about it. This link expires in 7 days."
        )
        sent = send_emailjs_template(
            _account_template_id(),
            {
                "app_name": app_name,
                "app_url": app_url,
                "support_email": _support_email(),
                "to_email": to_email,
                "to_name": recipient_name,
                "user_name": recipient_name,
                "account_role": "Guest",
                "is_provider": False,
                "is_customer": True,
                "is_verification": True,
                "is_welcome": False,
                "is_password_reset": False,
                "action_url": verify_url,
                "verify_url": verify_url,
                "reset_url": "",
                "dashboard_url": booking_url,
                "subject": subject,
                "headline": "Confirm your email for this booking",
                "message": message,
                "cta_label": "Confirm email",
                "expiry_text": "7 days",
            },
        )
        if not sent:
            sent = send_email(
                to_email, subject, f"Hi {recipient_name},\n\n{message}\n\n{verify_url}\n"
            )
        if not sent:
            logger.error("Booking confirmation link was not delivered; check the EMAILJS_* or SMTP_* settings.")
    except Exception:
        logger.exception("Failed sending the email confirmation for %s", booking_reference)


def send_welcome_email(
    to_email: str, recipient_name: str, role: str
) -> None:
    try:
        app_url = _app_url()
        app_name = _app_name()
        dashboard_url = f"{app_url}/dashboard" if role == "provider" else f"{app_url}/profile"
        sent = send_emailjs_template(
            _account_template_id(),
            {
                "app_name": app_name,
                "app_url": app_url,
                "support_email": _support_email(),
                "to_email": to_email,
                "to_name": recipient_name,
                "user_name": recipient_name,
                "account_role": role.capitalize(),
                "is_provider": role == "provider",
                "is_customer": role == "customer",
                "is_verification": False,
                "is_welcome": True,
                "is_password_reset": False,
                "action_url": dashboard_url,
                "verify_url": "",
                "reset_url": "",
                "dashboard_url": dashboard_url,
                "subject": f"Welcome to {app_name}",
                "headline": f"Welcome to {app_name}",
                "message": f"Your {role} email is confirmed and your account is ready.",
                "cta_label": "Open BookIT",
                "expiry_text": "",
            },
        )
        if not sent:
            send_email(
                to_email,
                f"Welcome to {app_name}",
                f"Hi {recipient_name},\n\nYour {role} email has been verified. You can sign in anytime at {dashboard_url}.\n",
            )
    except Exception:
        logger.exception("Failed sending welcome email to %s", to_email)


def send_password_reset_email(
    to_email: str, recipient_name: str, role: str, token: str
) -> None:
    try:
        app_url = _app_url()
        app_name = _app_name()
        reset_url = f"{app_url}/reset-password?token={quote(token)}"
        sent = send_emailjs_template(
            _account_template_id(),
            {
                "app_name": app_name,
                "app_url": app_url,
                "support_email": _support_email(),
                "to_email": to_email,
                "to_name": recipient_name,
                "user_name": recipient_name,
                "account_role": role.capitalize(),
                "is_provider": role == "provider",
                "is_customer": role == "customer",
                "is_verification": False,
                "is_welcome": False,
                "is_password_reset": True,
                "action_url": reset_url,
                "verify_url": "",
                "reset_url": reset_url,
                "dashboard_url": f"{app_url}/dashboard" if role == "provider" else f"{app_url}/profile",
                "subject": f"Reset your {app_name} password",
                "headline": "Reset your password",
                "message": f"We received a request to reset the password for your {role} account. This link expires in 24 hours.",
                "cta_label": "Reset password",
                "expiry_text": "24 hours",
            },
        )
        if not sent:
            send_email(
                to_email,
                f"Reset your {app_name} password",
                f"Hi {recipient_name},\n\nReset your {role} password by visiting:\n{reset_url}\n\nThis link expires in 24 hours. If you did not request this, you can ignore this message.\n",
            )
    except Exception:
        logger.exception("Failed sending password reset email to %s", to_email)


def send_new_booking_emails(
    *,
    to_client_email: str | None,
    client_name: str,
    client_phone: str | None,
    provider_email: str,
    provider_name: str,
    provider_username: str,
    provider_timezone: str,
    provider_location: str | None,
    booking_reference: str,
    service_name: str,
    booking_date: str,
    start_time: str,
    duration_minutes: int,
    currency: str,
    total_price: str,
    deposit_required: str,
    booking_status: str,
    expires_at: str | None,
    ics_content: str,
    google_calendar_url: str,
) -> None:
    try:
        app_url = _app_url()
        app_name = _app_name()
        api_origin = _api_origin()
        ics_download_url = (
            f"{api_origin}/api/v1/public/bookings/{quote(booking_reference)}/calendar.ics?key={create_calendar_key(booking_reference)}"
        )
        checkout_url = f"{app_url}/book/checkout/{quote(booking_reference)}"
        track_url = f"{app_url}/book?ref={quote(booking_reference)}"
        dashboard_url = f"{app_url}/dashboard/bookings"
        has_deposit = float(deposit_required or 0) > 0

        shared_params = {
            "app_name": app_name,
            "app_url": app_url,
            "support_email": _support_email(),
            "booking_reference": booking_reference,
            "service_name": service_name,
            "provider_name": provider_name,
            "provider_username": provider_username,
            "provider_location": provider_location or "See provider details",
            "timezone": provider_timezone,
            "appointment_date": booking_date,
            "start_time": start_time,
            "duration_minutes": str(duration_minutes),
            "currency": currency,
            "total_price": total_price,
            "deposit_required": deposit_required,
            "has_deposit": has_deposit,
            "booking_status": booking_status,
            "payment_status": "UNPAID",
            "expires_at": expires_at or "",
            "ics_download_url": ics_download_url,
            "ics_content": ics_content,
            "google_calendar_url": google_calendar_url,
            "checkout_url": checkout_url,
            "track_url": track_url,
            "dashboard_url": dashboard_url,
            "client_name": client_name,
            "client_email": to_client_email or "Not provided",
            "client_phone": client_phone or "Not provided",
            "is_new_booking": True,
            "is_status_update": False,
            "is_confirmed": False,
            "is_cancelled": False,
            "is_rescheduled": False,
            "is_payment_update": False,
        }

        template_id = _booking_template_id()

        if to_client_email:
            client_params = {
                **shared_params,
                "to_email": to_client_email,
                "to_name": client_name,
                "is_customer_booking": True,
                "is_provider_booking": False,
                "subject": f"Booking Reserved ({booking_reference}) - {service_name}",
                "headline": "Your booking slot is reserved",
                "message": (
                    f"Your appointment for {service_name} with {provider_name} is reserved. "
                    + (
                        f"A deposit of {currency} {deposit_required} is required within the reservation window."
                        if has_deposit
                        else "No upfront deposit is required; the provider will review and confirm shortly."
                    )
                ),
            }
            sent_client = send_emailjs_template(template_id, client_params)
            if not sent_client:
                send_email(
                    to_client_email,
                    f"Booking Reserved ({booking_reference}) - {service_name}",
                    (
                        f"Hi {client_name},\n\n"
                        f"Your booking with {provider_name} is reserved.\n"
                        f"Reference: {booking_reference}\n"
                        f"Service: {service_name}\n"
                        f"When: {booking_date} at {start_time} ({duration_minutes} min)\n"
                        f"Total: {currency} {total_price} | Deposit required: {currency} {deposit_required}\n"
                        f"Checkout & payment: {checkout_url}\n"
                        f"Download calendar (.ics): {ics_download_url}\n"
                    ),
                )

        provider_params = {
            **shared_params,
            "to_email": provider_email,
            "to_name": provider_name,
            "is_customer_booking": False,
            "is_provider_booking": True,
            "subject": f"New Booking ({booking_reference}) - {service_name}",
            "headline": "New booking received",
            "message": f"{client_name} reserved {service_name} on {booking_date} at {start_time}.",
        }
        sent_provider = send_emailjs_template(template_id, provider_params)
        if not sent_provider:
            send_email(
                provider_email,
                f"New Booking ({booking_reference}) - {service_name}",
                (
                    f"Hi {provider_name},\n\n"
                    f"You have a new booking from {client_name}.\n"
                    f"Reference: {booking_reference}\n"
                    f"Service: {service_name}\n"
                    f"When: {booking_date} at {start_time} ({duration_minutes} min)\n"
                    f"Total: {currency} {total_price} | Deposit required: {currency} {deposit_required}\n"
                    f"Download calendar (.ics): {ics_download_url}\n"
                    f"Manage in dashboard: {dashboard_url}\n"
                ),
            )
    except Exception:
        logger.exception("Failed sending new booking emails for %s", booking_reference)


def send_booking_status_email(
    *,
    to_email: str | None,
    recipient_name: str,
    provider_name: str,
    booking_reference: str,
    service_name: str,
    booking_date: str,
    start_time: str,
    status_headline: str,
    status_message: str,
    booking_status: str = "",
    payment_status: str = "",
    is_payment_update: bool = False,
    to_provider: bool = False,
) -> None:
    if not to_email:
        return
    try:
        app_url = _app_url()
        app_name = _app_name()
        api_origin = _api_origin()
        checkout_url = f"{app_url}/book/checkout/{quote(booking_reference)}"
        track_url = f"{app_url}/book?ref={quote(booking_reference)}"
        dashboard_url = f"{app_url}/dashboard/bookings"
        ics_download_url = (
            f"{api_origin}/api/v1/public/bookings/{quote(booking_reference)}/calendar.ics?key={create_calendar_key(booking_reference)}"
        )
        if to_provider:
            checkout_url = track_url = dashboard_url
        upper_headline = status_headline.upper()
        is_rescheduled = "RESCHEDULE" in upper_headline
        is_confirmed = (
            booking_status == "CONFIRMED" and not is_rescheduled and not to_provider
        )
        sent = send_emailjs_template(
            _booking_template_id(),
            {
                "app_name": app_name,
                "app_url": app_url,
                "support_email": _support_email(),
                "to_email": to_email,
                "to_name": recipient_name,
                "provider_name": provider_name,
                "booking_reference": booking_reference,
                "service_name": service_name,
                "appointment_date": booking_date,
                "start_time": start_time,
                "booking_status": booking_status,
                "payment_status": payment_status,
                "checkout_url": checkout_url,
                "track_url": track_url,
                "dashboard_url": dashboard_url,
                "ics_download_url": ics_download_url,
                "subject": f"{status_headline} ({booking_reference})",
                "headline": status_headline,
                "status_headline": status_headline,
                "message": status_message,
                "status_message": status_message,
                "is_new_booking": False,
                "is_customer_booking": False,
                "is_provider_booking": False,
                "is_status_update": True,
                "is_confirmed": is_confirmed,
                "is_cancelled": "CANCEL" in upper_headline or booking_status == "CANCELLED",
                "is_rescheduled": is_rescheduled,
                "is_payment_update": is_payment_update,
            },
        )
        if not sent:
            send_email(
                to_email,
                f"{status_headline} ({booking_reference})",
                f"Hi {recipient_name},\n\n{status_message}\n\nReference: {booking_reference}\nView status: {checkout_url}\nCalendar (.ics): {ics_download_url}\n",
            )
    except Exception:
        logger.exception("Failed sending status email for %s", booking_reference)
