"""Password hashing (Argon2id), access tokens (JWT) and opaque refresh tokens."""

import hashlib
import secrets
from datetime import timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.clock import system_clock
from app.config import get_settings
from app.errors import AuthenticationError

_hasher = PasswordHasher()  # argon2id with the library's recommended defaults


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def create_access_token(user_id: int, role: str, expires_delta: timedelta | None = None) -> str:
    settings = get_settings()
    secret = settings.validated_secret()
    expires = expires_delta or timedelta(minutes=settings.access_token_minutes)
    now = system_clock()
    payload = {"sub": str(user_id), "role": role, "iat": now, "exp": now + expires}
    return jwt.encode(payload, secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    settings = get_settings()
    try:
        return jwt.decode(
            token,
            settings.validated_secret(),
            algorithms=[settings.jwt_algorithm],
            options={"require": ["exp", "sub"]},
        )
    except jwt.PyJWTError as exc:
        raise AuthenticationError("Invalid or expired token") from exc


def generate_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def hash_refresh_token(token: str) -> str:
    """Only this hash is stored, so a database leak does not leak usable refresh tokens."""
    return hashlib.sha256(token.encode()).hexdigest()
