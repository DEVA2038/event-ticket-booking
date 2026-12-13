from app.models import Event, User
from app.seed import seed_admin, seed_demo_events


def test_seed_admin_creates_an_admin_once(db):
    assert seed_admin(db, "Boss@Example.com", "long-enough-pass") is True
    assert seed_admin(db, "boss@example.com", "different-pass") is False
    admin = db.query(User).filter_by(email="boss@example.com").one()
    assert admin.role == "admin" and admin.password_hash.startswith("$argon2")


def test_seed_demo_events_is_idempotent(db):
    first = seed_demo_events(db)
    assert first > 0
    assert seed_demo_events(db) == 0
    assert db.query(Event).count() == first
