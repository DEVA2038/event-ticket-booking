import os

# Must be set before the app is imported.
os.environ.setdefault("JWT_SECRET", "test-secret-0123456789abcdef0123456789")

import itertools
from datetime import UTC, datetime, timedelta

import pytest
from argon2 import PasswordHasher
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

import app.security as security
from app.database import Base, get_db, make_engine
from app.deps import get_clock
from app.main import app
from app.models import Booking, Event, User
from app.rate_limit import auth_limiter

# Test-only: cheap Argon2 parameters so hashing dozens of users stays fast.
security._hasher = PasswordHasher(time_cost=1, memory_cost=1024, parallelism=1)

NOW = datetime(2026, 12, 11, 12, 0, tzinfo=UTC)


class FakeClock:
    """Controllable clock: tests move time instead of sleeping."""

    def __init__(self):
        self.now = NOW

    def __call__(self):
        return self.now

    def advance(self, **kwargs):
        self.now += timedelta(**kwargs)


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    auth_limiter.reset()
    saved = auth_limiter.max_calls
    yield
    auth_limiter.max_calls = saved
    auth_limiter.reset()


@pytest.fixture
def clock():
    return FakeClock()


@pytest.fixture
def session_factory(tmp_path):
    # A real file-backed SQLite database (not :memory:), like the app uses.
    engine = make_engine(f"sqlite:///{tmp_path / 'test.db'}")
    Base.metadata.create_all(engine)
    yield sessionmaker(bind=engine)
    engine.dispose()


@pytest.fixture
def db(session_factory):
    with session_factory() as session:
        yield session


@pytest.fixture
def make_user(db):
    counter = itertools.count(1)

    def _make(email=None, role="user", password="password123", name="Test User"):
        user = User(
            email=email or f"user{next(counter)}@example.com",
            name=name,
            password_hash=security.hash_password(password),
            role=role,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    return _make


@pytest.fixture
def make_event(db, clock):
    counter = itertools.count(1)

    def _make(**overrides):
        n = next(counter)
        values = dict(
            event_code=f"EVT-{n}",
            name=f"Event {n}",
            description=f"Description {n}",
            venue="Grand Hall",
            category="concert",
            event_datetime=clock.now + timedelta(days=7),
            ticket_price_cents=2500,
            available_seats=10,
        )
        values.update(overrides)
        values.setdefault("total_seats", values["available_seats"])
        event = Event(**values)
        db.add(event)
        db.commit()
        db.refresh(event)
        return event

    return _make


@pytest.fixture
def seats_of(session_factory):
    """Read seats through a fresh session so stale ORM caches can't hide bugs."""

    def _seats(event_id):
        with session_factory() as session:
            return session.get(Event, event_id).available_seats

    return _seats


@pytest.fixture
def booking_count(session_factory):
    def _count(status=None):
        with session_factory() as session:
            stmt = select(func.count()).select_from(Booking)
            if status:
                stmt = stmt.where(Booking.status == status)
            return session.scalar(stmt)

    return _count


@pytest.fixture
def client(session_factory, clock):
    def override_db():
        session = session_factory()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_clock] = lambda: clock
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def register(client):
    def _register(email="user@example.com", password="password123", name="Test User"):
        response = client.post(
            "/api/auth/register", json={"email": email, "name": name, "password": password}
        )
        assert response.status_code == 201, response.text
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    return _register


@pytest.fixture
def admin_headers(client, make_user):
    make_user(email="admin@example.com", role="admin", password="adminpass123")
    response = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "adminpass123"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
