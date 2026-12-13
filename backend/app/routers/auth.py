from fastapi import APIRouter, Cookie, Depends, Response, status

from app.config import get_settings
from app.deps import get_auth_service
from app.errors import AuthenticationError
from app.rate_limit import rate_limit_auth
from app.schemas import LoginIn, RegisterIn, TokenOut, UserOut
from app.security import create_access_token
from app.services.auth_service import AuthService

COOKIE_NAME = "refresh_token"
COOKIE_PATH = "/api/auth"  # the browser only sends the refresh cookie to the auth endpoints

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _set_refresh_cookie(response: Response, raw_token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        COOKIE_NAME,
        raw_token,
        max_age=settings.refresh_token_days * 86400,
        httponly=True,  # not readable by JavaScript, which limits the impact of XSS
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path=COOKIE_PATH,
    )


def _token_response(user) -> TokenOut:
    return TokenOut(
        access_token=create_access_token(user.id, user.role),
        user=UserOut.model_validate(user),
    )


@router.post(
    "/register",
    response_model=TokenOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_auth)],
)
def register(body: RegisterIn, response: Response, service: AuthService = Depends(get_auth_service)):
    # Public registration always creates a regular user, never an admin.
    user = service.register(body.email, body.name, body.password)
    _set_refresh_cookie(response, service.issue_refresh_token(user.id))
    return _token_response(user)


@router.post("/login", response_model=TokenOut, dependencies=[Depends(rate_limit_auth)])
def login(body: LoginIn, response: Response, service: AuthService = Depends(get_auth_service)):
    user = service.authenticate(body.email, body.password)
    _set_refresh_cookie(response, service.issue_refresh_token(user.id))
    return _token_response(user)


@router.post("/refresh", response_model=TokenOut, dependencies=[Depends(rate_limit_auth)])
def refresh(
    response: Response,
    refresh_token: str | None = Cookie(default=None, alias=COOKIE_NAME),
    service: AuthService = Depends(get_auth_service),
):
    """Exchange the httpOnly refresh cookie for a new access token (and rotate the cookie)."""
    if not refresh_token:
        raise AuthenticationError("No refresh token")
    user, new_raw = service.rotate_refresh_token(refresh_token)
    _set_refresh_cookie(response, new_raw)
    return _token_response(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    refresh_token: str | None = Cookie(default=None, alias=COOKIE_NAME),
    service: AuthService = Depends(get_auth_service),
):
    if refresh_token:
        service.revoke_refresh_token(refresh_token)
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    response.delete_cookie(COOKIE_NAME, path=COOKIE_PATH)
    return response
