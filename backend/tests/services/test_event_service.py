from datetime import timedelta

import pytest

from app.errors import (
    DomainError,
    DuplicateEventCode,
    EventHasBookings,
    InvalidEventData,
    InvalidRange,
    InvalidSeatCount,
    NotFound,
)
from app.services.booking_service import BookingService
from app.services.event_service import EventFilters, EventService


@pytest.fixture
def service(db, clock):
    return EventService(db, clock)


def new_event_data(clock, **overrides):
    data = dict(
        event_code="NEW-1",
        name="New Event",
        description="",
        venue="Hall",
        category="concert",
        event_datetime=clock.now + timedelta(days=3),
        ticket_price_cents=1500,
        total_seats=50,
    )
    data.update(overrides)
    return data


# ---- create / update ----------------------------------------------------
def test_create_persists_event_with_all_seats_available(service, clock):
    event = service.create(new_event_data(clock))
    assert event.id is not None and event.event_code == "NEW-1"
    assert event.total_seats == 50 and event.available_seats == 50


def test_create_rejects_duplicate_code(service, clock):
    service.create(new_event_data(clock))
    with pytest.raises(DuplicateEventCode):
        service.create(new_event_data(clock, name="Other"))


def test_create_rejects_events_in_the_past(service, clock):
    with pytest.raises(InvalidEventData):
        service.create(new_event_data(clock, event_datetime=clock.now - timedelta(minutes=1)))


def test_update_rejects_code_used_by_another_event(service, make_event):
    first, second = make_event(event_code="A-1"), make_event(event_code="B-2")
    with pytest.raises(DuplicateEventCode):
        service.update(second.id, {"event_code": first.event_code})


def test_update_may_keep_its_own_code(service, make_event):
    event = make_event(event_code="KEEP-1")
    assert service.update(event.id, {"event_code": "KEEP-1", "name": "Renamed"}).name == "Renamed"


def test_update_changes_fields_and_touches_updated_at(service, make_event, clock):
    event = make_event(ticket_price_cents=1000)
    clock.advance(days=1)
    updated = service.update(event.id, {"ticket_price_cents": 1800})
    assert updated.ticket_price_cents == 1800
    assert updated.updated_at == clock.now


def test_update_cannot_move_an_event_into_the_past(service, make_event, clock):
    event = make_event()
    with pytest.raises(InvalidEventData):
        service.update(event.id, {"event_datetime": clock.now - timedelta(days=1)})


def test_price_change_does_not_alter_existing_booking_prices(service, db, clock, make_event, make_user):
    event = make_event(ticket_price_cents=2000)
    booking = BookingService(db, clock).book(make_user().id, event.id, tickets=2)
    service.update(event.id, {"ticket_price_cents": 9900})
    db.refresh(booking)
    assert booking.price_per_ticket_cents == 2000 and booking.total_price_cents == 4000


def test_update_unknown_event_is_not_found(service):
    with pytest.raises(NotFound):
        service.update(404, {"name": "x"})


# ---- delete -------------------------------------------------------------
def test_delete_removes_event_without_bookings(service, make_event):
    event = make_event()
    service.delete(event.id)
    with pytest.raises(NotFound):
        service.get(event.id)


def test_delete_is_blocked_by_confirmed_bookings(service, db, clock, make_event, make_user):
    event = make_event()
    BookingService(db, clock).book(make_user().id, event.id, tickets=1)
    with pytest.raises(EventHasBookings):
        service.delete(event.id)


def test_delete_is_blocked_by_cancelled_bookings_so_history_survives(
    service, db, clock, make_event, make_user
):
    event, user = make_event(), make_user()
    bookings = BookingService(db, clock)
    booking = bookings.book(user.id, event.id, tickets=1)
    bookings.cancel(user.id, booking.id)
    with pytest.raises(EventHasBookings):
        service.delete(event.id)
    assert bookings.get_for_user(user.id, booking.id).total_price_cents == event.ticket_price_cents


def test_date_and_venue_are_locked_while_confirmed_bookings_exist(service, db, clock, make_event, make_user):
    event = make_event()
    BookingService(db, clock).book(make_user().id, event.id, tickets=1)
    for change in ({"venue": "Elsewhere"}, {"event_datetime": clock.now + timedelta(days=90)}):
        with pytest.raises(DomainError) as caught:
            service.update(event.id, change)
        assert caught.value.code == "event_locked"
    assert service.update(event.id, {"name": "Renamed", "venue": event.venue}).name == "Renamed"


def test_resubmitting_an_unchanged_past_date_does_not_block_other_edits(service, make_event, clock):
    event = make_event(event_datetime=clock.now - timedelta(days=1))
    updated = service.update(event.id, {"event_datetime": event.event_datetime, "name": "Fixed typo"})
    assert updated.name == "Fixed typo"


# ---- add seats ----------------------------------------------------------
def test_add_seats_increases_total_and_available(service, make_event, seats_of):
    event = make_event(available_seats=5)
    updated = service.add_seats(event.id, 50)
    assert updated.available_seats == 55 and updated.total_seats == 55
    assert seats_of(event.id) == 55


def test_add_seats_after_sales_keeps_sold_count_consistent(service, db, clock, make_event, make_user):
    event = make_event(available_seats=10)
    BookingService(db, clock).book(make_user().id, event.id, tickets=4)
    updated = service.add_seats(event.id, 20)
    assert updated.total_seats == 30 and updated.available_seats == 26


@pytest.mark.parametrize("bad", [0, -3, 1.5, "10", None, True])
def test_add_seats_rejects_invalid_counts(service, make_event, seats_of, bad):
    event = make_event(available_seats=5)
    with pytest.raises(InvalidSeatCount):
        service.add_seats(event.id, bad)
    assert seats_of(event.id) == 5


def test_add_seats_to_unknown_event_is_not_found(service):
    with pytest.raises(NotFound):
        service.add_seats(404, 5)


# ---- listing and search -------------------------------------------------
def test_list_upcoming_excludes_past_events_and_sorts_by_start(service, make_event, clock):
    later = make_event(event_datetime=clock.now + timedelta(days=9))
    sooner = make_event(event_datetime=clock.now + timedelta(days=2))
    make_event(event_datetime=clock.now - timedelta(days=1))
    events, total = service.list_upcoming()
    assert [e.id for e in events] == [sooner.id, later.id] and total == 2


def test_pagination_returns_slices_and_the_overall_total(service, make_event, clock):
    created = [make_event(event_datetime=clock.now + timedelta(days=d)) for d in range(1, 6)]
    page1, total = service.list_upcoming(page=1, page_size=2)
    page3, _ = service.list_upcoming(page=3, page_size=2)
    beyond, _ = service.list_upcoming(page=9, page_size=2)
    assert total == 5
    assert [e.id for e in page1] == [created[0].id, created[1].id]
    assert [e.id for e in page3] == [created[4].id]
    assert beyond == []


@pytest.fixture
def catalogue(make_event, clock):
    return {
        "jazz": make_event(
            event_code="JAZ-1",
            name="Blue Jazz Night",
            description="Live trio",
            venue="Opera House",
            category="concert",
            ticket_price_cents=3000,
            event_datetime=clock.now + timedelta(days=2),
        ),
        "tech": make_event(
            event_code="TEC-1",
            name="Tech Summit",
            description="Kubernetes talks",
            venue="Expo Centre",
            category="conference",
            ticket_price_cents=9000,
            event_datetime=clock.now + timedelta(days=10),
        ),
        "match": make_event(
            event_code="SPT-1",
            name="Cup Final",
            description="Football",
            venue="Opera Stadium",
            category="sports",
            ticket_price_cents=500,
            event_datetime=clock.now + timedelta(days=20),
        ),
    }


def ids(result):
    return {e.id for e in result[0]}


def test_search_by_name_is_case_insensitive_substring(service, catalogue):
    assert ids(service.search(EventFilters(q="JAZZ"))) == {catalogue["jazz"].id}


def test_search_q_also_matches_event_code_and_description(service, catalogue):
    assert ids(service.search(EventFilters(q="tec-1"))) == {catalogue["tech"].id}
    assert ids(service.search(EventFilters(q="kubernetes"))) == {catalogue["tech"].id}


def test_search_by_venue(service, catalogue):
    assert ids(service.search(EventFilters(venue="opera"))) == {catalogue["jazz"].id, catalogue["match"].id}


def test_search_by_category(service, catalogue):
    assert ids(service.search(EventFilters(category="Sports"))) == {catalogue["match"].id}


def test_search_by_price_range_is_inclusive(service, catalogue):
    found = service.search(EventFilters(price_min=500, price_max=3000))
    assert ids(found) == {catalogue["jazz"].id, catalogue["match"].id}


def test_search_by_date_range(service, catalogue, clock):
    found = service.search(
        EventFilters(date_from=clock.now + timedelta(days=5), date_to=clock.now + timedelta(days=15))
    )
    assert ids(found) == {catalogue["tech"].id}


def test_search_combines_filters_with_and(service, catalogue):
    assert service.search(EventFilters(venue="opera", category="concert", price_max=1000)) == ([], 0)


def test_search_treats_percent_as_literal(service, catalogue):
    assert service.search(EventFilters(q="%")) == ([], 0)


def test_search_excludes_past_events_unless_requested(service, make_event, clock):
    past = make_event(event_datetime=clock.now - timedelta(days=3), name="Old Gig")
    assert service.search(EventFilters(q="Old Gig")) == ([], 0)
    assert ids(service.search(EventFilters(q="Old Gig", include_past=True))) == {past.id}


def test_search_rejects_inverted_ranges(service, clock):
    with pytest.raises(InvalidRange):
        service.search(EventFilters(price_min=900, price_max=100))
    with pytest.raises(InvalidRange):
        service.search(EventFilters(date_from=clock.now + timedelta(days=2), date_to=clock.now))
