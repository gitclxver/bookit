import os
import time
from collections import defaultdict, deque
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.database import engine
from app.routes import auth, providers, services, availability, bookings, payments
from app.routes import configuration, operations, notifications, calendar, audit

app = FastAPI(title="BookIt API", description="Multi-provider service booking platform API", version="1.1.0")
origins = [item.strip().rstrip("/") for item in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000,https://api-bookit.vercel.app,").split(",") if item.strip()]
for extra_origin_var in ("APP_URL", "FRONTEND_URL"):
    extra_origin = os.getenv(extra_origin_var, "").strip().rstrip("/")
    if extra_origin and extra_origin not in origins:
        origins.append(extra_origin)
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Job-Secret"])

# Lightweight per-process request throttling for local/single-instance deployments.
# Use a shared Redis-backed limiter or gateway protection when running multiple instances.
_request_buckets = defaultdict(deque)

@app.middleware("http")
async def basic_api_protection(request: Request, call_next):
    if request.url.path in {"/", "/health"} or request.method == "OPTIONS":
        return await call_next(request)
    client_ip = request.client.host if request.client else "unknown"
    sensitive = request.url.path.startswith("/api/v1/auth/") or "/public/providers/" in request.url.path and request.method == "POST"
    limit = 20 if sensitive else 120
    now = time.monotonic()
    key = (client_ip, "sensitive" if sensitive else "general")
    bucket = _request_buckets[key]
    while bucket and now - bucket[0] >= 60:
        bucket.popleft()
    if len(bucket) >= limit:
        return JSONResponse(status_code=429, content={"detail": "Too many requests. Please try again shortly."}, headers={"Retry-After": "60"})
    bucket.append(now)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "DENY"
    return response

for module in (auth, providers, services, availability, bookings, payments, configuration, operations, notifications, calendar, audit):
    app.include_router(module.router, prefix="/api/v1")

@app.get("/")
def home():
    return {"name": "BookIt API", "status": "running", "version": app.version}

@app.get("/health")
def health():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"status": "healthy", "database": "connected"}
