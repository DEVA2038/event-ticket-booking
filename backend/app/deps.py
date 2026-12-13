"""FastAPI dependencies."""

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.clock import Clock, system_clock
from app.database import get_db
from app.errors import AuthenticationError, PermissionDenied
from app.models import User
from app.security import decode_access_token
from app.services.auth_service import AuthService
from app.services.booking_service import BookingService
from app.services.event_service import EventService

bearer_scheme = HTTPBearer(auto_error=False)


def get_clock() -> Clock:
    return system_clock


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise AuthenticationError("Authentication required")
    payload = decode_access_token(credentials.credentials)
    user = db.get(User, int(payload["sub"]))
    if user is None:
        raise AuthenticationError("User no longer exists")
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise PermissionDenied("Admin access required")
    return user


def get_auth_service(db: Session = Depends(get_db), clock: Clock = Depends(get_clock)):
    return AuthService(db, clock)


def get_event_service(db: Session = Depends(get_db), clock: Clock = Depends(get_clock)):
    return EventService(db, clock)


def get_booking_service(db: Session = Depends(get_db), clock: Clock = Depends(get_clock)):
    return BookingService(db, clock)
