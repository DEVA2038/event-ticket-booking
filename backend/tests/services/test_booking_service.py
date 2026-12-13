import threading
from datetime import timedelta

import pytest

from app.errors import (
    BookingAlreadyCancelled,
    EventAlreadyStarted,
    InsufficientSeats,
    InvalidTicketCount,
    NotBookingOwner,
    NotFound,
)
from app.models import Event
from app.services.booking_service import BookingService


@pytest.fixture
def service(db, clock):
    return BookingService(db, clock)


# ---- booking ------------------------------------------------------------
def test_booking_decreases_seats_and_records_everything(service, make_event, make_user, clock, seats_of):
    event = make_event(available_seats=10, ticket_price_cents=2500)
    user = make_user()

    booking = service.book(user.id, event.id, tickets=3)

    assert booking.user_id == user.id and booking.event_id == event.id
    assert booking.ticket_quantity == 3
    assert booking.price_per_ticket_cents == 2500
    assert booking.total_price_cents == 7500
    assert booking.status == "confirmed"
    assert booking.booked_at == clock.now
    assert booking.cancelled_at is None
    assert seats_of(event.id) == 7


@pytest.mark.parametrize("bad", [0, -1, 2.5, "2", None, True])
def test_invalid_ticket_counts_are_rejected_and_seats_unchanged(
    service, make_event, make_user, seats_of, booking_count, bad
):
    event = make_event(available_seats=10)
    with pytest.raises(InvalidTicketCount):
        service.book(make_user().id, event.id, tickets=bad)
    assert seats_of(event.id) == 10
    assert booking_count() == 0


def test_more_tickets_than_seats_is_rejected_and_seats_unchanged(
    service, make_event, make_user, seats_of, booking_count
):
    event = make_event(available_seats=4)
    with pytest.raises(InsufficientSeats):
        service.book(make_user().id, event.id, tickets=5)
    assert seats_of(event.id) == 4
    assert booking_count() == 0


def test_booking_exactly_the_remaining_seats_sells_out_the_event(service, make_event, make_user, seats_of):
    event = make_event(available_seats=4)
    service.book(make_user().id, event.id, tickets=4)
    assert seats_of(event.id) == 0
    with pytest.raises(InsufficientSeats):
        service.book(make_user().id, event.id, tickets=1)


def test_past_event_cannot_be_booked(service, make_event, make_user, clock, seats_of):
    event = make_event(event_datetime=clock.now - timedelta(hours=1))
    with pytest.raises(EventAlreadyStarted):
        service.book(make_user().id, event.id, tickets=1)
    assert seats_of(event.id) == 10


def test_event_starting_exactly_now_cannot_be_booked(service, make_event, make_user, clock):
    event = make_event(event_datetime=clock.now)
    with pytest.raises(EventAlreadyStarted):
        service.book(make_user().id, event.id, tickets=1)


def test_booking_closes_when_time_passes_the_start(service, make_event, make_user, clock):
    event = make_event(event_datetime=clock.now + timedelta(hours=2))
    user = make_user()
    service.book(user.id, event.id, tickets=1)
    clock.advance(hours=2)
    with pytest.raises(EventAlreadyStarted):
        service.book(user.id, event.id, tickets=1)


def test_booking_unknown_event_is_not_found(service, make_user):
    with pytest.raises(NotFound):
        service.book(make_user().id, 9999, tickets=1)


def test_price_is_locked_at_booking_time(service, db, make_event, make_user):
    event = make_event(ticket_price_cents=2000)
    booking = service.book(make_user().id, event.id, tickets=2)

    event_row = db.get(Event, event.id)
    event_row.ticket_price_cents = 9900
    db.commit()
    db.refresh(booking)

    assert booking.price_per_ticket_cents == 2000
    assert booking.total_price_cents == 4000


def test_total_price_uses_integer_arithmetic_for_awkward_prices(service, make_event, make_user):
    event = make_event(ticket_price_cents=1999, available_seats=10)  # $19.99 x 3
    assert service.book(make_user().id, event.id, tickets=3).total_price_cents == 5997


# ---- cancellation -------------------------------------------------------
def test_cancel_returns_tickets_and_marks_booking_cancelled(service, make_event, make_user, clock, seats_of):
    event = make_event(available_seats=10)
    user = make_user()
    booking = service.book(user.id, event.id, tickets=4)
    assert seats_of(event.id) == 6

    cancelled = service.cancel(user.id, booking.id)

    assert cancelled.status == "cancelled"
    assert cancelled.cancelled_at == clock.now
    assert seats_of(event.id) == 10


def test_cancelling_twice_is_rejected_and_does_not_restore_seats_twice(
    service, make_event, make_user, seats_of
):
    event = make_event(available_seats=10)
    user = make_user()
    booking = service.book(user.id, event.id, tickets=4)
    service.cancel(user.id, booking.id)
    with pytest.raises(BookingAlreadyCancelled):
        service.cancel(user.id, booking.id)
    assert seats_of(event.id) == 10


def test_only_the_booking_owner_can_cancel(service, make_event, make_user, seats_of):
    event = make_event(available_seats=10)
    owner, stranger = make_user(), make_user()
    booking = service.book(owner.id, event.id, tickets=2)
    with pytest.raises(NotBookingOwner):
        service.cancel(stranger.id, booking.id)
    assert seats_of(event.id) == 8


def test_cannot_cancel_after_event_has_started(service, make_event, make_user, clock, seats_of):
    event = make_event(event_datetime=clock.now + timedelta(hours=1), available_seats=10)
    user = make_user()
    booking = service.book(user.id, event.id, tickets=2)
    clock.advance(hours=1)
    with pytest.raises(EventAlreadyStarted):
        service.cancel(user.id, booking.id)
    assert seats_of(event.id) == 8


def test_cancelling_unknown_booking_is_not_found(service, make_user):
    with pytest.raises(NotFound):
        service.cancel(make_user().id, 9999)


def test_cancelled_seats_can_be_booked_again(service, make_event, make_user, seats_of):
    event = make_event(available_seats=2)
    first, second = make_user(), make_user()
    booking = service.book(first.id, event.id, tickets=2)
    service.cancel(first.id, booking.id)
    service.book(second.id, event.id, tickets=2)
    assert seats_of(event.id) == 0


# ---- reading ------------------------------------------------------------
def test_get_for_user_enforces_ownership(service, make_event, make_user):
    event = make_event()
    owner, stranger = make_user(), make_user()
    booking = service.book(owner.id, event.id, tickets=1)
    assert service.get_for_user(owner.id, booking.id).id == booking.id
    with pytest.raises(NotBookingOwner):
        service.get_for_user(stranger.id, booking.id)
    with pytest.raises(NotFound):
        service.get_for_user(owner.id, 9999)


def test_list_for_user_returns_only_own_bookings_newest_first(service, make_event, make_user, clock):
    event = make_event()
    me, other = make_user(), make_user()
    first = service.book(me.id, event.id, tickets=1)
    clock.advance(minutes=5)
    second = service.book(me.id, event.id, tickets=1)
    service.book(other.id, event.id, tickets=1)
    assert [b.id for b in service.list_for_user(me.id)] == [second.id, first.id]


def test_is_cancellable_reflects_status_and_start_time(service, make_event, make_user, clock):
    event = make_event(event_datetime=clock.now + timedelta(hours=1))
    user = make_user()
    booking = service.book(user.id, event.id, tickets=1)
    assert service.is_cancellable(booking)
    clock.advance(hours=1)
    assert not service.is_cancellable(booking)


# ---- overselling and concurrency ----------------------------------------
def test_sequential_bookings_cannot_oversell_the_last_seats(service, make_event, make_user, seats_of):
    event = make_event(available_seats=3)
    service.book(make_user().id, event.id, tickets=2)
    with pytest.raises(InsufficientSeats):
        service.book(make_user().id, event.id, tickets=2)
    assert seats_of(event.id) == 1


def _run_threads(target, args_list):
    threads = [threading.Thread(target=target, args=args) for args in args_list]
    for t in threads:
        t.start()
    for t in threads:
        t.join()


def test_concurrent_bookings_never_oversell(
    session_factory, make_event, make_user, clock, seats_of, booking_count
):
    event_id = make_event(available_seats=5).id
    user_ids = [make_user().id for _ in range(12)]
    outcomes: list[str] = []

    def attempt(user_id: int):
        with session_factory() as session:
            try:
                BookingService(session, clock).book(user_id, event_id, tickets=1)
                outcomes.append("booked")
            except InsufficientSeats:
                outcomes.append("sold_out")

    _run_threads(attempt, [(uid,) for uid in user_ids])

    assert outcomes.count("booked") == 5
    assert outcomes.count("sold_out") == 7
    assert seats_of(event_id) == 0
    assert booking_count("confirmed") == 5


def test_concurrent_cancellation_restores_seats_exactly_once(
    session_factory, service, make_event, make_user, clock, seats_of
):
    event_id = make_event(available_seats=10).id
    user_id = make_user().id
    booking_id = service.book(user_id, event_id, tickets=4).id
    assert seats_of(event_id) == 6
    outcomes: list[str] = []

    def attempt():
        with session_factory() as session:
            try:
                BookingService(session, clock).cancel(user_id, booking_id)
                outcomes.append("cancelled")
            except BookingAlreadyCancelled:
                outcomes.append("already")

    _run_threads(attempt, [() for _ in range(6)])

    assert outcomes.count("cancelled") == 1
    assert outcomes.count("already") == 5
    assert seats_of(event_id) == 10  # restored once, never 14
