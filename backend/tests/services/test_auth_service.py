import pytest

from app.errors import AuthenticationError, EmailAlreadyRegistered
from app.services.auth_service import AuthService


@pytest.fixture
def service(db, clock):
    return AuthService(db, clock)


def test_register_normalises_email_and_never_stores_plaintext(service):
    user = service.register(" Ann@Example.com ", "Ann", "password123")
    assert user.email == "ann@example.com"
    assert user.password_hash != "password123"
    assert user.role == "user"


def test_register_rejects_duplicate_email_case_insensitively(service):
    service.register("a@example.com", "A", "password123")
    with pytest.raises(EmailAlreadyRegistered):
        service.register("A@EXAMPLE.COM", "B", "password123")


def test_authenticate_checks_password(service):
    service.register("a@example.com", "A", "password123")
    assert service.authenticate("A@example.com", "password123").email == "a@example.com"
    with pytest.raises(AuthenticationError):
        service.authenticate("a@example.com", "nope-nope")
    with pytest.raises(AuthenticationError):
        service.authenticate("nobody@example.com", "password123")


def test_refresh_rotation_issues_new_token_and_revokes_the_old_one(service):
    user = service.register("a@example.com", "A", "password123")
    first = service.issue_refresh_token(user.id)

    same_user, second = service.rotate_refresh_token(first)

    assert same_user.id == user.id and second != first
    with pytest.raises(AuthenticationError):  # single use
        service.rotate_refresh_token(first)
    assert service.rotate_refresh_token(second)[0].id == user.id


def test_unknown_refresh_token_is_rejected(service):
    with pytest.raises(AuthenticationError):
        service.rotate_refresh_token("made-up-token")


def test_expired_refresh_token_is_rejected(service, clock):
    user = service.register("a@example.com", "A", "password123")
    token = service.issue_refresh_token(user.id)
    clock.advance(days=8)
    with pytest.raises(AuthenticationError):
        service.rotate_refresh_token(token)


def test_revoked_refresh_token_cannot_be_used_and_revoke_is_idempotent(service):
    user = service.register("a@example.com", "A", "password123")
    token = service.issue_refresh_token(user.id)
    service.revoke_refresh_token(token)
    service.revoke_refresh_token(token)
    service.revoke_refresh_token("never-existed")
    with pytest.raises(AuthenticationError):
        service.rotate_refresh_token(token)


def test_refresh_token_lifetime_follows_settings(service, clock, monkeypatch):
    monkeypatch.setenv("REFRESH_TOKEN_DAYS", "1")
    user = service.register("a@example.com", "A", "password123")
    token = service.issue_refresh_token(user.id)
    clock.advance(days=1, minutes=1)
    with pytest.raises(AuthenticationError):
        service.rotate_refresh_token(token)


def test_unknown_email_still_costs_a_password_hash_check(db, monkeypatch):
    calls = []
    monkeypatch.setattr("app.services.auth_service.verify_password", lambda *a: calls.append(a) or False)
    with pytest.raises(AuthenticationError):
        AuthService(db).authenticate("ghost@example.com", "password123")
    assert len(calls) == 1
