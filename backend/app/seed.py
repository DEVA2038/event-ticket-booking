"""Provisioning commands.

python -m app.seed admin   # needs ADMIN_EMAIL and ADMIN_PASSWORD in the environment
python -m app.seed demo    # sample events for local development
"""

import argparse
import sys
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.clock import system_clock
from app.config import get_settings
from app.database import get_session_factory
from app.models import Event, User
from app.services.auth_service import AuthService

# (code, name, description, venue, category, days ahead, price in cents, seats)
DEMO_EVENTS = [
    (
        "JAZZ-001",
        "Midnight Jazz Sessions",
        "Late-night live jazz with a rotating cast of quartets.",
        "Blue Note Hall",
        "concert",
        6,
        2500,
        120,
    ),
    (
        "TECH-101",
        "Cloud Native Summit",
        "Two tracks on platform engineering, observability and delivery.",
        "Convention Centre",
        "conference",
        14,
        12000,
        300,
    ),
    (
        "SPRT-007",
        "City Derby: Lions vs Tigers",
        "The season's biggest local fixture.",
        "Riverside Stadium",
        "sports",
        21,
        4500,
        5000,
    ),
    (
        "THTR-042",
        "The Glass Menagerie",
        "A new staging of the Tennessee Williams classic.",
        "Royal Playhouse",
        "theatre",
        10,
        3500,
        80,
    ),
    (
        "CONC-220",
        "Indie Night Vol. 3",
        "Three up-and-coming bands, one small room.",
        "The Warehouse",
        "concert",
        3,
        1800,
        2,
    ),
    (
        "CONF-310",
        "Product Design Day",
        "Talks and workshops on designing for real users.",
        "Studio Loft",
        "conference",
        30,
        8000,
        60,
    ),
]


def seed_admin(db: Session, email: str, password: str) -> bool:
    """Create the admin if missing. Returns True if a new account was created."""
    email = email.strip().lower()
    if db.scalar(select(User).where(User.email == email)) is not None:
        return False
    AuthService(db).register(email, "Administrator", password, role="admin")
    return True


def seed_demo_events(db: Session) -> int:
    now = system_clock()
    created = 0
    for code, name, description, venue, category, days, price, seats in DEMO_EVENTS:
        if db.scalar(select(Event).where(Event.event_code == code)) is None:
            when = (now + timedelta(days=days)).replace(minute=0, second=0, microsecond=0)
            db.add(
                Event(
                    event_code=code,
                    name=name,
                    description=description,
                    venue=venue,
                    category=category,
                    event_datetime=when,
                    ticket_price_cents=price,
                    total_seats=seats,
                    available_seats=seats,
                )
            )
            created += 1
    db.commit()
    return created


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.seed")
    parser.add_argument("command", choices=["admin", "demo"])
    args = parser.parse_args(argv)
    with get_session_factory()() as session:
        if args.command == "admin":
            settings = get_settings()
            if not settings.admin_email or not settings.admin_password:
                print("Set ADMIN_EMAIL and ADMIN_PASSWORD in the environment first.", file=sys.stderr)
                return 1
            if len(settings.admin_password) < 8:
                print("ADMIN_PASSWORD must be at least 8 characters.", file=sys.stderr)
                return 1
            made = seed_admin(session, settings.admin_email, settings.admin_password)
            print("Admin created." if made else "Admin already exists; nothing changed.")
        else:
            print(f"Created {seed_demo_events(session)} demo event(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
