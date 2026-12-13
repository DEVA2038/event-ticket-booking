from app.rate_limit import auth_limiter


def test_register_returns_token_user_and_sets_httponly_refresh_cookie(client):
    r = client.post(
        "/api/auth/register", json={"email": "A@Example.com", "name": "Ann", "password": "password123"}
    )
    assert r.status_code == 201
    body = r.json()
    assert body["access_token"] and body["token_type"] == "bearer"
    assert body["user"]["email"] == "a@example.com" and body["user"]["role"] == "user"
    assert "password" not in str(body)
    cookie = r.headers["set-cookie"].lower()
    assert "refresh_token=" in cookie and "httponly" in cookie and "path=/api/auth" in cookie
    assert "samesite=lax" in cookie


def test_refresh_token_is_never_in_the_response_body(client):
    r = client.post(
        "/api/auth/register", json={"email": "a@example.com", "name": "A", "password": "password123"}
    )
    assert "refresh" not in r.text.lower()


def test_register_cannot_escalate_to_admin(client):
    r = client.post(
        "/api/auth/register",
        json={"email": "e@example.com", "name": "E", "password": "password123", "role": "admin"},
    )
    assert r.status_code == 201 and r.json()["user"]["role"] == "user"


def test_register_duplicate_email_is_conflict(client, register):
    register(email="dup@example.com")
    r = client.post(
        "/api/auth/register", json={"email": "DUP@example.com", "name": "X", "password": "password123"}
    )
    assert r.status_code == 409 and r.json()["code"] == "email_already_registered"


def test_register_validates_input(client):
    cases = [
        {"email": "a@example.com", "name": "A", "password": "short"},
        {"email": "nope", "name": "A", "password": "password123"},
        {"email": "a@example.com", "name": "  ", "password": "password123"},
    ]
    for body in cases:
        assert client.post("/api/auth/register", json=body).status_code == 422


def test_login_succeeds_with_correct_credentials(client, register):
    register(email="me@example.com", password="password123")
    r = client.post("/api/auth/login", json={"email": "me@example.com", "password": "password123"})
    assert r.status_code == 200 and r.json()["access_token"]


def test_login_fails_with_same_message_for_wrong_password_and_unknown_email(client, register):
    register(email="me@example.com")
    wrong = client.post("/api/auth/login", json={"email": "me@example.com", "password": "badbadbad"})
    unknown = client.post("/api/auth/login", json={"email": "who@example.com", "password": "password123"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["detail"] == unknown.json()["detail"]


def test_protected_endpoints_require_a_valid_token(client, make_event):
    event = make_event()
    assert client.get("/api/bookings/me").status_code == 401
    assert client.post(f"/api/events/{event.id}/book", json={"tickets": 1}).status_code == 401
    assert client.get("/api/bookings/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_refresh_returns_a_working_access_token_and_rotates_the_cookie(client, register):
    register()
    old_cookie = client.cookies.get("refresh_token")
    r = client.post("/api/auth/refresh")
    assert r.status_code == 200
    new_cookie = client.cookies.get("refresh_token")
    assert new_cookie and new_cookie != old_cookie
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get("/api/bookings/me", headers=headers).status_code == 200


def test_replaying_an_old_refresh_token_is_rejected(client, register):
    register()
    old_cookie = client.cookies.get("refresh_token")
    assert client.post("/api/auth/refresh").status_code == 200
    client.cookies.clear()
    replay = client.post("/api/auth/refresh", headers={"Cookie": f"refresh_token={old_cookie}"})
    assert replay.status_code == 401


def test_refresh_without_cookie_is_unauthorised(client):
    assert client.post("/api/auth/refresh").status_code == 401


def test_logout_revokes_the_refresh_token_and_clears_the_cookie(client, register):
    register()
    token = client.cookies.get("refresh_token")
    r = client.post("/api/auth/logout")
    assert r.status_code == 204
    assert "refresh_token=" in r.headers["set-cookie"].lower()  # deletion header
    client.cookies.clear()
    replay = client.post("/api/auth/refresh", headers={"Cookie": f"refresh_token={token}"})
    assert replay.status_code == 401


def test_logout_without_a_session_is_harmless(client):
    assert client.post("/api/auth/logout").status_code == 204


def test_auth_endpoints_are_rate_limited(client):
    auth_limiter.max_calls = 3
    body = {"email": "x@example.com", "password": "wrong-password"}
    statuses = [client.post("/api/auth/login", json=body).status_code for _ in range(5)]
    assert statuses[:3] == [401, 401, 401]
    assert statuses[3:] == [429, 429]
    assert client.post("/api/auth/login", json=body).json()["code"] == "rate_limited"


def test_rate_limit_buckets_are_separate_per_endpoint(client):
    auth_limiter.max_calls = 3
    bad = {"email": "x@example.com", "password": "wrong-password"}
    assert [client.post("/api/auth/login", json=bad).status_code for _ in range(4)][-1] == 429
    fresh = {"email": "new@example.com", "name": "New", "password": "password123"}
    assert client.post("/api/auth/register", json=fresh).status_code == 201
