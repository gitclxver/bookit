import os
from datetime import datetime, timedelta, timezone
import jwt
from dotenv import load_dotenv
from pwdlib import PasswordHash

load_dotenv()
password_hash = PasswordHash.recommended()
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "development-only-change-this-secret")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return password_hash.verify(password, hashed)


def create_access_token(subject_id: int, role: str = "provider") -> str:
    expires = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    return jwt.encode({"sub": str(subject_id), "role": role, "exp": expires}, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
    return {"id": int(payload["sub"]), "role": payload.get("role", "provider")}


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
