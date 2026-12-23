import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone
import jwt
from dotenv import load_dotenv
from pwdlib import PasswordHash

load_dotenv()
password_hash = PasswordHash.recommended()
_DEFAULT_SECRET = "development-only-change-this-secret"
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", _DEFAULT_SECRET)
JWT_SECRET_IS_SAFE = JWT_SECRET_KEY not in {"", _DEFAULT_SECRET, "replace_with_a_long_random_secret"}
IS_PRODUCTION = os.getenv("APP_URL", "").strip().lower().startswith("https://")
if IS_PRODUCTION and not JWT_SECRET_IS_SAFE:
    raise RuntimeError("Set JWT_SECRET_KEY to a long random value before running in production.")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return password_hash.verify(password, hashed)


_DUMMY_HASH = password_hash.hash("no account uses this password")


def verify_login(password: str, hashed: str | None) -> bool:
    valid = password_hash.verify(password, hashed or _DUMMY_HASH)
    return valid and hashed is not None


def password_fingerprint(hashed: str) -> str:
    return hmac.new(JWT_SECRET_KEY.encode(), hashed.encode(), hashlib.sha256).hexdigest()[:24]


def create_access_token(subject_id: int, role: str, hashed_password: str) -> str:
    expires = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    return jwt.encode(
        {"sub": str(subject_id), "role": role, "exp": expires, "fp": password_fingerprint(hashed_password)},
        JWT_SECRET_KEY, algorithm=JWT_ALGORITHM,
    )


def decode_access_token(token: str) -> dict:
    payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
    if "purpose" in payload:
        raise ValueError("Email links cannot be used to sign in")
    return {"id": int(payload["sub"]), "role": payload["role"], "fp": str(payload["fp"])}


def create_action_token(
    subject_id: int,
    role: str,
    purpose: str,
    email: str,
    fingerprint: str | None = None,
    expires_minutes: int = 60,
) -> str:
    expires = datetime.now(timezone.utc) + timedelta(minutes=expires_minutes)
    payload = {
        "sub": str(subject_id),
        "role": role,
        "purpose": purpose,
        "email": email,
        "exp": expires,
    }
    if fingerprint is not None:
        payload["fp"] = fingerprint
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def create_calendar_key(reference: str) -> str:
    return hmac.new(JWT_SECRET_KEY.encode(), f"calendar:{reference}".encode(), hashlib.sha256).hexdigest()[:32]


def decode_action_token(token: str, expected_purpose: str) -> dict:
    payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
    if payload.get("purpose") != expected_purpose:
        raise ValueError("Invalid token purpose")
    return {
        "id": int(payload["sub"]),
        "role": payload.get("role", "provider"),
        "email": payload.get("email", ""),
        "fp": payload.get("fp"),
    }
