import os
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import DataError, IntegrityError
from app.database import engine
from app.rate_limit import limiter, request_rules
from app.security import IS_PRODUCTION
from app.routes import admin, auth, providers, services, availability, bookings, payments
from app.routes import configuration, operations, notifications, calendar, audit

app = FastAPI(
    title="BookIt API",
    description="Multi-provider service booking platform API",
    version="1.1.0",
    max_body_size=256 * 1024,
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
)


@app.exception_handler(IntegrityError)
def conflicting_data(request: Request, error: IntegrityError):
    return JSONResponse(status_code=409, content={"detail": "This conflicts with something already saved."})


@app.exception_handler(DataError)
def unusable_data(request: Request, error: DataError):
    return JSONResponse(status_code=422, content={"detail": "Some of these details cannot be saved."})


@app.middleware("http")
async def basic_api_protection(request: Request, call_next):
    seconds = 0
    if request.url.path not in {"/", "/health"} and request.method != "OPTIONS":
        seconds = limiter.take(*request_rules(request))
    if seconds:
        response = JSONResponse(
            status_code=429,
            content={"detail": "Too many requests. Please try again shortly."},
            headers={"Retry-After": str(seconds)},
        )
    else:
        response = await call_next(request)

    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Cache-Control"] = "no-store"
    if IS_PRODUCTION:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    return response

origins = [
    item.strip().rstrip("/")
    for item in os.getenv("CORS_ORIGINS", "").split(",")
    if item.strip()
]
for default in (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://api-bookit.vercel.app",
):
    if default not in origins:
        origins.append(default)
for extra_origin_var in ("APP_URL", "FRONTEND_URL"):
    extra_origin = os.getenv(extra_origin_var, "").strip().rstrip("/")
    if extra_origin and extra_origin not in origins:
        origins.append(extra_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"https://api-bookit[a-z0-9-]*\.vercel\.app",
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
    max_age=600,
)

for module in (auth, providers, services, availability, bookings, payments, configuration, operations, notifications, calendar, audit, admin):
    app.include_router(module.router, prefix="/api/v1")

@app.get("/")
def home():
    return {"name": "BookIt API", "status": "running", "version": app.version}

@app.get("/health")
def health():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"status": "healthy", "database": "connected"}