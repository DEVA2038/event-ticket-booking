import pytest

from app.config import get_settings


def test_missing_or_short_jwt_secret_is_refused(monkeypatch):
    monkeypatch.delenv("JWT_SECRET", raising=False)
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        get_settings().validated_secret()
    monkeypatch.setenv("JWT_SECRET", "too-short")
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        get_settings().validated_secret()


def test_long_jwt_secret_is_accepted(monkeypatch):
    monkeypatch.setenv("JWT_SECRET", "s" * 40)
    assert get_settings().validated_secret() == "s" * 40
