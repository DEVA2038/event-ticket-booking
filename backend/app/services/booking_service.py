"""Booking and cancellation rules.

Seat changes are done with a single conditional UPDATE inside the transaction so
two concurrent requests can never both take the last seats (no read-then-write).
"""

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.clock import Clock
from app.errors import (
    BookingAlreadyCancelled,
    EventAlreadyStarted,
    InsufficientSeats,
    InvalidTicketCount,
    NotBookingOwner,
    NotFound,
)
from app.models import Booking, Event
from app.validation import is_whole_number_at_least_one


class BookingService:
    def __init__(self, db: Session, clock: Clock):
        self.db = db
        self.clock = clock

    def book(self, user_id: int, event_id: int, tickets: int) -> Booking:
        if not is_whole_number_at_least_one(tickets):
            raise InvalidTicketCount("Tickets must be a whole number of at least 1")

        event = self.db.get(Event, event_id)
        if event is None:
            raise NotFound("Event not found")
        now = self.clock()
        if event.event_datetime <= now:
            raise EventAlreadyStarted("This event has already started and cannot be booked")

        reserved = self.db.execute(
            update(Event)
            .where(Event.id == event_id, Event.available_seats >= tickets)
            .values(available_seats=Event.available_seats - tickets)
            .execution_options(synchronize_session=False)
        )
        if reserved.rowcount == 0:
            self.db.rollback()
            self.db.refresh(event)
            raise InsufficientSeats(f"Only {event.available_seats} seat(s) left; you asked for {tickets}")

        # Re-read under the write lock so the locked-in price is the current one.
        self.db.refresh(event)
        booking = Booking(
            user_id=user_id,
            event_id=event_id,
            ticket_quantity=tickets,
            price_per_ticket_cents=event.ticket_price_cents,
            total_price_cents=event.ticket_price_cents * tickets,
            status="confirmed",
            booked_at=now,
        )
        self.db.add(booking)
        self.db.commit()
        self.db.refresh(booking)
        return booking

    def cancel(self, user_id: int, booking_id: int) -> Booking:
        booking = self.get_for_user(user_id, booking_id)
        if booking.status == "cancelled":
            raise BookingAlreadyCancelled("This booking is already cancelled")
        now = self.clock()
        if booking.event.event_datetime <= now:
            raise EventAlreadyStarted("Bookings cannot be cancelled once the event has started")

        flipped = self.db.execute(
            update(Booking)
            .where(Booking.id == booking_id, Booking.status == "confirmed")
            .values(status="cancelled", cancelled_at=now)
            .execution_options(synchronize_session=False)
        )
        if flipped.rowcount == 0:  # a concurrent request cancelled it first
            self.db.rollback()
            raise BookingAlreadyCancelled("This booking is already cancelled")
        self.db.execute(
            update(Event)
            .where(Event.id == booking.event_id)
            .values(available_seats=Event.available_seats + booking.ticket_quantity)
            .execution_options(synchronize_session=False)
        )
        self.db.commit()
        self.db.refresh(booking)
        return booking

    def get_for_user(self, user_id: int, booking_id: int) -> Booking:
        booking = self.db.get(Booking, booking_id)
        if booking is None:
            raise NotFound("Booking not found")
        if booking.user_id != user_id:
            raise NotBookingOwner("You can only access your own bookings")
        return booking

    def list_for_user(self, user_id: int) -> list[Booking]:
        stmt = (
            select(Booking)
            .where(Booking.user_id == user_id)
            .order_by(Booking.booked_at.desc(), Booking.id.desc())
        )
        return list(self.db.scalars(stmt))

    def is_cancellable(self, booking: Booking) -> bool:
        return booking.status == "confirmed" and booking.event.event_datetime > self.clock()
