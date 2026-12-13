"""Runtime configuration, read from environment variables on every call."""

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    database_url: str
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    cookie_secure: bool = False
    cookie_samesite: str = "lax"
    auth_rate_limit: int = 10
    auth_rate_window_seconds: int = 60
    admin_email: str | None = None
    admin_password: str | None = None
    cors_origins: tuple[str, ...] = ("http://localhost:5173",)

    def validated_secret(self) -> str:
        """The JWT signing key. There is deliberately no default: a known key lets anyone forge tokens."""
        if len(self.jwt_secret) < 32:
            raise RuntimeError("JWT_SECRET must be set to a random value of at least 32 characters")
        return self.jwt_secret


_dotenv_loaded = False


def _load_dotenv() -> None:
    """Read backend/.env (KEY=VALUE lines) once. Real environment variables always win."""
    global _dotenv_loaded
    if _dotenv_loaded:
        return
    _dotenv_loaded = True
    path = Path(__file__).resolve().parent.parent / ".env"
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.strip().strip('"').strip("'")
        if value:  # an empty `JWT_SECRET=` in .env.example must not mask the dev default
            os.environ.setdefault(key.strip(), value)


def get_settings() -> Settings:
    _load_dotenv()
    return Settings(
        database_url=os.getenv("DATABASE_URL", "sqlite:///./tickets.db"),
        jwt_secret=os.getenv("JWT_SECRET", ""),
        access_token_minutes=int(os.getenv("ACCESS_TOKEN_MINUTES", "15")),
        refresh_token_days=int(os.getenv("REFRESH_TOKEN_DAYS", "7")),
        cookie_secure=os.getenv("COOKIE_SECURE", "false").lower() == "true",
        cookie_samesite=os.getenv("COOKIE_SAMESITE", "lax").lower(),
        auth_rate_limit=int(os.getenv("AUTH_RATE_LIMIT", "10")),
        auth_rate_window_seconds=int(os.getenv("AUTH_RATE_WINDOW_SECONDS", "60")),
        admin_email=os.getenv("ADMIN_EMAIL"),
        admin_password=os.getenv("ADMIN_PASSWORD"),
        cors_origins=tuple(
            o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()
        ),
    )
