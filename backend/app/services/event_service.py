"""Event management, search and seat additions."""

from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import delete, exists, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.clock import Clock, to_utc
from app.errors import (
    DuplicateEventCode,
    EventHasBookings,
    EventLocked,
    InvalidEventData,
    InvalidRange,
    InvalidSeatCount,
    NotFound,
)
from app.models import Booking, Event
from app.validation import is_whole_number_at_least_one


@dataclass
class EventFilters:
    q: str | None = None  # matches name, event code or description
    venue: str | None = None
    category: str | None = None
    date_from: datetime | None = None
    date_to: datetime | None = None
    price_min: int | None = None  # cents
    price_max: int | None = None  # cents
    include_past: bool = False


class EventService:
    def __init__(self, db: Session, clock: Clock):
        self.db = db
        self.clock = clock

    # ---- queries -------------------------------------------------------
    def get(self, event_id: int) -> Event:
        event = self.db.get(Event, event_id)
        if event is None:
            raise NotFound("Event not found")
        return event

    def list_upcoming(self, page: int = 1, page_size: int = 12) -> tuple[list[Event], int]:
        return self.search(EventFilters(), page, page_size)

    def search(self, f: EventFilters, page: int = 1, page_size: int = 12) -> tuple[list[Event], int]:
        """Returns (events on this page, total matching events)."""
        if f.date_from and f.date_to and f.date_from > f.date_to:
            raise InvalidRange("date_from must not be after date_to")
        if f.price_min is not None and f.price_max is not None and f.price_min > f.price_max:
            raise InvalidRange("price_min must not exceed price_max")

        stmt = select(Event)
        if not f.include_past:
            stmt = stmt.where(Event.event_datetime > self.clock())
        if f.q:
            stmt = stmt.where(
                Event.name.icontains(f.q, autoescape=True)
                | Event.event_code.icontains(f.q, autoescape=True)
                | Event.description.icontains(f.q, autoescape=True)
            )
        if f.venue:
            stmt = stmt.where(Event.venue.icontains(f.venue, autoescape=True))
        if f.category:
            stmt = stmt.where(func.lower(Event.category) == f.category.strip().lower())
        if f.date_from:
            stmt = stmt.where(Event.event_datetime >= f.date_from)
        if f.date_to:
            stmt = stmt.where(Event.event_datetime <= f.date_to)
        if f.price_min is not None:
            stmt = stmt.where(Event.ticket_price_cents >= f.price_min)
        if f.price_max is not None:
            stmt = stmt.where(Event.ticket_price_cents <= f.price_max)

        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        page_stmt = (
            stmt.order_by(Event.event_datetime, Event.id).limit(page_size).offset((page - 1) * page_size)
        )
        return list(self.db.scalars(page_stmt)), total

    # ---- commands ------------------------------------------------------
    def create(self, data: dict) -> Event:
        """`data` carries total_seats; every seat starts out available."""
        self._ensure_in_future(data["event_datetime"])
        self._ensure_code_free(data["event_code"])
        event = Event(**data, available_seats=data["total_seats"])
        self.db.add(event)
        self._commit(event.event_code)
        self.db.refresh(event)
        return event

    def update(self, event_id: int, changes: dict) -> Event:
        """Seat counts are not editable here (use add_seats); bookings never change the past.

        Existing bookings keep their stored price, so price edits are safe. Moving an event into the past
        would strand confirmed bookings, so that is rejected.
        """
        event = self.get(event_id)
        new_time = to_utc(changes["event_datetime"]) if "event_datetime" in changes else event.event_datetime
        time_changed = new_time != event.event_datetime
        venue_changed = changes.get("venue", event.venue) != event.venue
        if (time_changed or venue_changed) and self._has_confirmed_bookings(event_id):
            raise EventLocked("Date and venue cannot change while confirmed bookings exist")
        if time_changed:
            self._ensure_in_future(new_time)
        new_code = changes.get("event_code")
        if new_code is not None and new_code != event.event_code:
            self._ensure_code_free(new_code)
        for field, value in changes.items():
            setattr(event, field, value)
        event.updated_at = self.clock()
        self._commit(changes.get("event_code", event.event_code))
        self.db.refresh(event)
        return event

    def delete(self, event_id: int) -> None:
        event = self.get(event_id)
        # One atomic statement: a booking made at the same moment cannot slip in between check and delete.
        # Cancelled bookings also block deletion because they are the history of what was sold.
        removed = self.db.execute(
            delete(Event)
            .where(Event.id == event_id, ~exists().where(Booking.event_id == Event.id))
            .execution_options(synchronize_session=False)
        )
        if removed.rowcount == 0:
            self.db.rollback()
            raise EventHasBookings(
                "This event has bookings (including cancelled ones) and cannot be deleted."
            )
        self.db.expunge(event)
        self.db.commit()

    def add_seats(self, event_id: int, seats: int) -> Event:
        if not is_whole_number_at_least_one(seats):
            raise InvalidSeatCount("Seats to add must be a whole number of at least 1")
        self.get(event_id)
        self.db.execute(
            update(Event)
            .where(Event.id == event_id)
            .values(
                total_seats=Event.total_seats + seats,
                available_seats=Event.available_seats + seats,
                updated_at=self.clock(),
            )
            .execution_options(synchronize_session=False)
        )
        self.db.commit()
        event = self.get(event_id)
        self.db.refresh(event)
        return event

    # ---- helpers -------------------------------------------------------
    def _has_confirmed_bookings(self, event_id: int) -> bool:
        return self.db.scalar(
            select(exists().where(Booking.event_id == event_id, Booking.status == "confirmed"))
        )

    def _ensure_in_future(self, when: datetime) -> None:
        if to_utc(when) <= self.clock():
            raise InvalidEventData("The event date and time must be in the future")

    def _ensure_code_free(self, code: str) -> None:
        if self.db.scalar(select(Event.id).where(Event.event_code == code)) is not None:
            raise DuplicateEventCode(f"An event with code '{code}' already exists")

    def _commit(self, code: str) -> None:
        try:
            self.db.commit()
        except IntegrityError:
            self.db.rollback()
            self._ensure_code_free(code)  # translate a race on the unique index
            raise
