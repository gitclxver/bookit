BOOKIT

A multi-provider service booking platform with a FastAPI backend, PostgreSQL database, and Next.js frontend.


1. TECHNOLOGIES USED

Backend:
- Python 3
- FastAPI and Uvicorn
- SQLAlchemy 2.0 and Psycopg 3
- Alembic for database migrations
- Pydantic for request and response validation
- PyJWT and pwdlib (Argon2) for authentication and token signing
- HTTPX for EmailJS REST API calls (plus optional Python smtplib fallback)

Frontend:
- Next.js 16 (App Router, Turbopack, Cache Components)
- React 19 and TypeScript
- Tailwind CSS 4
- Lucide React icons
- Client-side stale-while-revalidate caching and background server warm-up for free-tier hosting

Infrastructure and Services:
- Neon (managed serverless PostgreSQL)
- Render (FastAPI API hosting)
- Vercel (Next.js frontend hosting)
- EmailJS (transactional email via 2 conditional templates)


2. ARCHITECTURE OVERVIEW

The project is split into two applications in one repository:

- backend/
  FastAPI REST API mounted under /api/v1, with / and /health at the root.
  app/main.py configures CORS, security headers, and per-process request rate limiting.
  app/routes/ holds route modules for auth, providers, services, availability, bookings, payments, configuration, operations, notifications, calendar (.ics), and audit logs.
  app/services/booking_service.py handles slot validation, timezone checks, deposit calculation, overlap prevention, and idempotency keys.
  app/services/email.py handles EmailJS delivery (throttled to respect the 1 request per second limit), SMTP fallback, and .ics calendar generation inside FastAPI BackgroundTasks so API responses never block.

- frontend/
  Next.js App Router application.
  next.config.ts proxies /api/v1/*, /api/health, and /api/info to BOOKIT_API_ORIGIN so browser requests avoid cross-origin issues.
  Public routes:
  - / : landing page
  - /book and /book/[username] : guest booking flow (no sign-in required) and booking tracker
  - /book/checkout/[reference] : reservation checkout page with deposit timer, payment options, .ics download, and status confirmation
  - /profile : optional customer portal (sign in, register, manage bookings, reschedule, cancel, notifications)
  - /verify-email, /forgot-password, /reset-password : email confirmation and password recovery
  Provider routes:
  - /dashboard, /dashboard/bookings, /dashboard/services, /dashboard/availability, /dashboard/payments, /dashboard/audit, /dashboard/settings

Async and Free-Tier Resilience:
- frontend/src/lib/server-warmup.ts pings /health in the background so sleeping free-tier API instances start waking immediately.
- frontend/src/lib/swr-cache.ts caches public provider schedules, services, and profile bookings locally so pages render immediately while refreshing live data in the background.
- frontend/src/lib/api.ts retries GET requests and Idempotency-Key booking POST requests automatically if the backend returns 502, 503, or 504 during cold start.


3. DATABASE SCHEMA

PostgreSQL managed through SQLAlchemy models in backend/app/models/entities.py and Alembic migrations in backend/migrations/versions/:

- providers: business profile, unique username, email, password_hash, location, timezone, currency, email_verified, is_active
- customers: first_name, last_name, email, phone, optional password_hash (null for guest bookings), email_verified, is_active
- services: provider-owned services with FIXED or HOURLY pricing, price, duration_minutes, is_active
- availability: weekly open windows per weekday (0 = Monday to 6 = Sunday)
- availability_exceptions: date-specific closures or custom opening hours
- booking_rules: deposit_percent, min_notice_hours, max_advance_days, payment_window_minutes, cancellation_notice_hours
- payment_methods: EFT, DIRECT_DEPOSIT, EWALLET, EASYWALLET, MOBILE_WALLET with bank details, phone_number, instructions, is_active, is_deleted
- bookings: reference (BK-...), date, start_time, duration_minutes, total_price, deposit_required, status, payment_status, expires_at, idempotency_key
- payments: booking_id, payment_method_id, amount, reference, status, provider_note, refunded_amount
- notifications: in-app notifications for providers and customers
- audit_logs: immutable log of booking and payment actions

Migrations:
- 0001_initial: base schema
- 0002_wallet_payment_methods: phone_number and mobile wallet types on payment_methods
- 0003_email_verify_and_method_delete: email_verified on providers and customers, is_deleted on payment_methods


4. EMAILJS SETUP (2 CONDITIONAL TEMPLATES)

The backend uses two EmailJS templates configured in backend/.env:
- EMAILJS_ACCOUNT_TEMPLATE_ID: receives boolean flags is_verification, is_welcome, is_password_reset, plus action_url, verify_url, reset_url, subject, headline, message, to_email, to_name, app_name, app_url, support_email.
- EMAILJS_BOOKING_TEMPLATE_ID: receives boolean flags is_new_booking, is_customer_booking, is_provider_booking, is_status_update, is_confirmed, is_cancelled, is_rescheduled, is_payment_update, has_deposit, plus booking_reference, service_name, appointment_date, start_time, duration_minutes, total_price, deposit_required, checkout_url, track_url, dashboard_url, ics_download_url, ics_content, google_calendar_url.

Make sure non-browser API requests are allowed in EmailJS Account Security settings when sending from the FastAPI backend.


5. LOCAL DEVELOPMENT

Backend:
1. cd backend
2. Create and activate a Python virtual environment, then run: pip install -r requirements.txt
3. Copy backend/.env.example to backend/.env and fill in DATABASE_URL, JWT_SECRET_KEY, and EmailJS values.
4. Run migrations: alembic upgrade head
5. Start the API: uvicorn app.main:app --reload

Frontend:
1. cd frontend
2. Copy frontend/.env.example to frontend/.env.local
3. Install dependencies: pnpm install
4. Start the dev server: pnpm dev


6. DEPLOYMENT (NEON + RENDER + VERCEL)

Step 1 - Database on Neon:
1. Create a Neon project and database.
2. Copy the PostgreSQL connection string and ensure it uses the psycopg driver prefix and SSL:
   postgresql+psycopg://USER:PASSWORD@HOST/DBNAME?sslmode=require

Step 2 - Backend on Render:
1. Connect the repository to Render as a Web Service.
2. Set Root Directory to backend.
3. Build Command: pip install -r requirements.txt
4. Start Command: alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --timeout-keep-alive 75
5. Health Check Path: /health
6. Add environment variables from backend/.env.example (DATABASE_URL, JWT_SECRET_KEY, APP_NAME, APP_URL, API_PUBLIC_URL, SUPPORT_EMAIL, CORS_ORIGINS, BOOKIT_JOB_SECRET, and EmailJS keys).
   Set APP_URL and CORS_ORIGINS to your Vercel frontend URL.
   Set API_PUBLIC_URL to your Render service URL so emailed .ics download links point to the live backend.

Step 3 - Frontend on Vercel:
1. Import the repository in Vercel and set Root Directory to frontend.
2. Add environment variables:
   - BOOKIT_API_ORIGIN = https://your-render-service.onrender.com
   - NEXT_PUBLIC_API_URL = /api/v1
3. Deploy. After Vercel gives you the live domain, confirm APP_URL and CORS_ORIGINS in Render match that exact https:// URL.
