from datetime import timedelta
from decimal import Decimal

import pytest

from app.errors import AuthenticationError
from app.money import cents_to_decimal, decimal_to_cents
from app.security import (
    create_access_token,
    decode_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)


def test_password_is_hashed_with_argon2id_and_verifiable():
    hashed = hash_password("s3cret-pass")
    assert hashed.startswith("$argon2id$")
    assert "s3cret-pass" not in hashed
    assert verify_password("s3cret-pass", hashed)
    assert not verify_password("wrong", hashed)


def test_same_password_gets_different_salted_hashes():
    assert hash_password("same-pass-1") != hash_password("same-pass-1")


def test_verify_password_handles_garbage_hash():
    assert not verify_password("x", "not-an-argon2-hash")


def test_token_round_trip_carries_subject_and_role():
    payload = decode_access_token(create_access_token(7, "admin"))
    assert payload["sub"] == "7" and payload["role"] == "admin"


def test_expired_token_is_rejected():
    token = create_access_token(1, "user", expires_delta=timedelta(seconds=-5))
    with pytest.raises(AuthenticationError):
        decode_access_token(token)


def test_tampered_token_is_rejected():
    with pytest.raises(AuthenticationError):
        decode_access_token(create_access_token(1, "user") + "x")


def test_refresh_tokens_are_random_and_stored_only_as_hashes():
    first, second = generate_refresh_token(), generate_refresh_token()
    assert first != second and len(first) >= 40
    assert hash_refresh_token(first) != first and len(hash_refresh_token(first)) == 64


def test_money_conversion_is_exact():
    assert decimal_to_cents(Decimal("19.99")) == 1999
    assert decimal_to_cents(Decimal("0.29")) == 29
    assert str(cents_to_decimal(2500)) == "25.00"
    assert str(cents_to_decimal(5)) == "0.05"
