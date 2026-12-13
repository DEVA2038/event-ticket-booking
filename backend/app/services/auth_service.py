"""Registration, credential checks and refresh-token lifecycle."""

from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.clock import Clock, system_clock
from app.config import get_settings
from app.errors import AuthenticationError, EmailAlreadyRegistered
from app.models import RefreshToken, User
from app.security import generate_refresh_token, hash_password, hash_refresh_token, verify_password

_DUMMY_HASH = hash_password("timing-equaliser")  # so unknown emails cost the same time as wrong passwords


class AuthService:
    def __init__(self, db: Session, clock: Clock = system_clock):
        self.db = db
        self.clock = clock

    # ---- accounts ------------------------------------------------------
    def register(self, email: str, name: str, password: str, role: str = "user") -> User:
        email = email.strip().lower()
        if self._find_by_email(email) is not None:
            raise EmailAlreadyRegistered("An account with this email already exists")
        user = User(email=email, name=name, password_hash=hash_password(password), role=role)
        self.db.add(user)
        try:
            self.db.commit()
        except IntegrityError:  # lost a race with a concurrent registration
            self.db.rollback()
            raise EmailAlreadyRegistered("An account with this email already exists") from None
        self.db.refresh(user)
        return user

    def authenticate(self, email: str, password: str) -> User:
        user = self._find_by_email(email.strip().lower())
        # Same message for unknown email and wrong password: don't reveal which.
        password_ok = verify_password(password, user.password_hash if user else _DUMMY_HASH)
        if user is None or not password_ok:
            raise AuthenticationError("Invalid email or password")
        return user

    # ---- refresh tokens ------------------------------------------------
    def issue_refresh_token(self, user_id: int) -> str:
        raw = generate_refresh_token()
        expires = self.clock() + timedelta(days=get_settings().refresh_token_days)
        self.db.add(RefreshToken(user_id=user_id, token_hash=hash_refresh_token(raw), expires_at=expires))
        self.db.commit()
        return raw

    def rotate_refresh_token(self, raw: str) -> tuple[User, str]:
        """Single-use refresh tokens: the presented token is revoked and a new one issued."""
        row = self.db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw)))
        now = self.clock()
        if row is None or row.revoked_at is not None or row.expires_at <= now:
            raise AuthenticationError("Invalid or expired refresh token")
        revoked = self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.id == row.id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
            .execution_options(synchronize_session=False)
        )
        if revoked.rowcount == 0:  # a concurrent request used this token first
            self.db.rollback()
            raise AuthenticationError("Invalid or expired refresh token")
        self.db.commit()
        user = self.db.get(User, row.user_id)
        if user is None:
            raise AuthenticationError("User no longer exists")
        return user, self.issue_refresh_token(user.id)

    def revoke_refresh_token(self, raw: str) -> None:
        """Idempotent: revoking an unknown or already revoked token is not an error."""
        self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.token_hash == hash_refresh_token(raw), RefreshToken.revoked_at.is_(None))
            .values(revoked_at=self.clock())
            .execution_options(synchronize_session=False)
        )
        self.db.commit()

    def _find_by_email(self, email: str) -> User | None:
        return self.db.scalar(select(User).where(User.email == email))
