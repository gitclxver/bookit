# BookIt Backend — Expanded Development Build

FastAPI + PostgreSQL backend for a multi-provider service booking platform. Provider public URLs use usernames, for example `/api/v1/public/providers/northstar_learning`.

## Included functionality

### Provider platform
- Provider registration/login using Argon2 password hashes and JWT bearer tokens.
- Provider profile retrieval and editing.
- Provider-owned services and weekly availability windows.
- Date-specific availability exceptions.
- Provider booking rules (deposit %, notice, advance window, payment deadline, cancellation notice).
- Provider-managed EFT/direct-deposit methods.

### Customer and booking platform
- Guest booking creation without an account.
- Optional customer registration/login and authenticated booking history.
- Provider/customer ownership checks on protected operations.
- Booking availability validation, overlap prevention, provider timezone checks and idempotency key support.
- Provider/customer cancellation and rescheduling.
- Booking state transitions and secure reference-based booking lookup.
- Calendar `.ics` download for a booking.

### Payments and operations
- Payment submission against provider-configured payment methods.
- Provider payment verification/rejection, partial balance payments and refund records.
- In-app notification records for provider/customer events.
- Audit log records for important booking/payment operations.
- Protected scheduled endpoint to expire pending-payment bookings.
- Optional SMTP helper (delivery is not automatically dispatched; use a background worker in production).

### Quality and security baseline
- Pydantic request validation, SQLAlchemy persistence and Alembic migrations.
- JWT role claims (`provider` and `customer`).
- Provider/customer record isolation on protected endpoints.
- Lightweight per-process request throttling (20/min for authentication/public booking creation, 120/min general) and baseline security headers.
- Database constraints and transactions for core records.
- Health endpoint checks the database connection.
- Unit tests for price calculations and a package import smoke test.

## 1. Local setup (Windows PowerShell)

From the backend directory:

```powershell
.\env\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Copy `.env.example` to `.env`, then set strong local secrets. Keep `.env` out of Git.

Generate secrets:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Use a generated value for `JWT_SECRET_KEY` and another for `BOOKIT_JOB_SECRET`.

Start PostgreSQL:

```powershell
docker compose up -d
docker compose ps
```

Apply database migrations:

```powershell
alembic upgrade head
```

Start the API:

```powershell
uvicorn app.main:app --reload
```

- Swagger: http://127.0.0.1:8000/docs
- OpenAPI JSON: http://127.0.0.1:8000/openapi.json
- Health: http://127.0.0.1:8000/health

## 2. Updating an existing BookIt database

This package adds migration `0003_platform_features` after the existing username migration. Back up important data before applying migrations. Do not delete the Docker volume to apply schema changes.

```powershell
alembic current
alembic upgrade head
```

If Alembic reports that the database is not at the expected revision, stop and inspect `alembic current` before trying to stamp or downgrade anything.

## 3. Suggested Swagger test order

1. `POST /api/v1/auth/register` — register a provider.
2. `POST /api/v1/auth/login` — obtain provider JWT; click **Authorize** and paste the token.
3. `GET /api/v1/providers/me` — verify provider identity.
4. `PUT /api/v1/booking-rules` — set booking rules.
5. `POST /api/v1/payment-methods` — configure EFT or direct deposit.
6. `POST /api/v1/services` — create a service.
7. `PUT /api/v1/availability` — set weekly working hours.
8. `POST /api/v1/public/providers/{username}/bookings` — create a guest booking. Send `Idempotency-Key` header to test safe retries.
9. `GET /api/v1/bookings` — provider booking list.
10. `POST /api/v1/public/bookings/{reference}/payments` — submit payment proof/reference.
11. `POST /api/v1/payments/{payment_id}/verify` — provider verifies or rejects payment.
12. Test customer account routes: `/api/v1/auth/customers/register`, `/api/v1/auth/customers/login`, and `/api/v1/customers/me/bookings` using a customer token.

## 4. Main API groups

| Group | Routes |
|---|---|
| Authentication | `/api/v1/auth/*` |
| Provider profile | `/api/v1/providers/me`, `/api/v1/public/providers/{username}` |
| Services | `/api/v1/services`, `/api/v1/public/providers/{username}/services` |
| Availability | `/api/v1/availability`, `/api/v1/availability/exceptions`, public availability lookup |
| Booking rules | `/api/v1/booking-rules` |
| Payment methods | `/api/v1/payment-methods`, public provider payment methods |
| Bookings | `/api/v1/public/providers/{username}/bookings`, `/api/v1/bookings`, customer booking history |
| Booking operations | cancellation and rescheduling routes under `/api/v1/bookings` and `/api/v1/customer/bookings` |
| Payments | public payment submission, provider payment list/verification/refund |
| Notifications | `/api/v1/notifications/provider`, `/api/v1/notifications/customer` |
| Audit | `/api/v1/audit-logs` |
| Calendar | `/api/v1/public/bookings/{reference}/calendar.ics` |

## 5. Booking and payment states

Booking states used by this backend:
- `PENDING_PAYMENT`
- `PENDING_CONFIRMATION`
- `CONFIRMED`
- `COMPLETED`
- `CANCELLED`
- `REJECTED`

Payment states used by this backend:
- `UNPAID`
- `AWAITING_VERIFICATION`
- `DEPOSIT_PAID`
- `PARTIALLY_PAID`
- `PAID`
- `REJECTED`
- `REFUNDED`

A booking with a required deposit is held pending payment, then awaits provider verification. A verified payment meeting the deposit threshold confirms the booking. The provider can then mark it completed or cancelled. Remaining balance payments can be submitted against a confirmed booking.

## 6. Scheduled expiration job

Pending bookings are also checked lazily when a slot is evaluated or a payment is submitted. For reliable cleanup, schedule this endpoint with a cloud cron service:

`POST /api/v1/internal/jobs/expire-bookings`

Send header `X-Job-Secret: <BOOKIT_JOB_SECRET>`. Do not expose the secret in frontend code.

## 7. Tests

Run:

```powershell
pytest -q
```

The smoke test requires the dependencies in `requirements.txt` and a valid `DATABASE_URL` in `.env`. The unit tests cover fixed/hourly price calculations. For full integration testing, use a separate disposable PostgreSQL test database; do not point tests at production data.

## 8. Configuration

- `DATABASE_URL`: SQLAlchemy PostgreSQL connection URL.
- `JWT_SECRET_KEY`: long random signing secret.
- `JWT_ALGORITHM`: normally `HS256`.
- `ACCESS_TOKEN_EXPIRE_MINUTES`: token lifetime.
- `AUTO_VERIFY_TEST_EMAILS`: set to `true` locally so accounts on `example.com` or `.test` skip email confirmation. Leave it off in production.
- `CORS_ORIGINS`: comma-separated allowed frontend origins.
- `BOOKIT_JOB_SECRET`: protects the scheduled expiry endpoint.
- `SMTP_*`: optional SMTP configuration for the email helper.

## 9. Important limitations before production

This is a feature-expanded development baseline, not a fully production-certified payment or notification platform.

- EFT/direct deposit are manual payment methods. No bank/payment gateway is integrated.
- `proof_url` stores a URL/reference; file upload, malware scanning and private object storage still need implementation.
- Notification records are stored in PostgreSQL. A background worker and email provider must be configured for reliable delivery/retries.
- Customer email verification/password reset flows are not implemented yet; add verification before treating customer email addresses as verified identities.
- The SMTP helper is optional and is not automatically invoked by booking requests.
- Calendar support currently generates a downloadable `.ics` event. It does not synchronize with Apple/Google accounts.
- Refunds are recorded for bookkeeping; no money is moved automatically.
- The expiry endpoint needs a scheduled caller in deployment.
- Replace the in-memory request limiter with a shared Redis-backed limiter or gateway policy when running multiple instances; add monitoring, backups, secret rotation, HTTPS, security review and concurrency/load tests before accepting significant real-world traffic.
- The current in-process API does not include staff/team member scheduling.

### Admin area

The admin page lives at `/admin` and needs a strong `JWT_SECRET_KEY`. After `alembic upgrade head`, create the first super admin (or recover one) from the backend directory:

```powershell
python -m app.create_admin
```

## 10. Deployment notes

Set the production `DATABASE_URL`, `JWT_SECRET_KEY`, `CORS_ORIGINS` and `BOOKIT_JOB_SECRET` in the hosting provider's secret/environment settings. Run `alembic upgrade head` as a release/pre-deploy step. Start with:

```bash
uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --timeout-keep-alive 75
```

Never commit `.env`, database credentials, JWT secrets or customer payment details to Git.
