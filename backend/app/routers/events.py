import math
from decimal import Decimal

from fastapi import APIRouter, Depends, Query, Response, status

from app.clock import Clock
from app.deps import get_booking_service, get_clock, get_current_user, get_event_service, require_admin
from app.models import User
from app.money import decimal_to_cents
from app.routers.bookings import booking_out
from app.schemas import (
    AddSeatsIn,
    BookIn,
    BookingOut,
    EventCreate,
    EventOut,
    EventPage,
    EventUpdate,
    UtcDatetime,
)
from app.services.booking_service import BookingService
from app.services.event_service import EventFilters, EventService

# Reading events is public (visitors can browse); writes and booking require authentication.
router = APIRouter(prefix="/api/events", tags=["events"])


def event_out(event, clock: Clock) -> EventOut:
    out = EventOut.model_validate(event)
    out.has_started = event.event_datetime <= clock()
    out.sold_out = event.available_seats == 0
    return out


def event_page(events, total: int, page: int, page_size: int, clock: Clock) -> EventPage:
    return EventPage(
        items=[event_out(e, clock) for e in events],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.get("", response_model=EventPage)
def list_events(
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
    service: EventService = Depends(get_event_service),
    clock: Clock = Depends(get_clock),
):
    events, total = service.list_upcoming(page, page_size)
    return event_page(events, total, page, page_size, clock)


# Declared before "/{event_id}" so "search" is not parsed as an id.
@router.get("/search", response_model=EventPage)
def search_events(
    q: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    date_from: UtcDatetime | None = None,
    date_to: UtcDatetime | None = None,
    price_min: str | None = Query(None, pattern=r"^\d+(\.\d{1,2})?$", description='Decimal, e.g. "10.50"'),
    price_max: str | None = Query(None, pattern=r"^\d+(\.\d{1,2})?$", description='Decimal, e.g. "99.00"'),
    include_past: bool = False,
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=100),
    service: EventService = Depends(get_event_service),
    clock: Clock = Depends(get_clock),
):
    filters = EventFilters(
        q=q,
        venue=venue,
        category=category,
        date_from=date_from,
        date_to=date_to,
        price_min=None if price_min is None else decimal_to_cents(Decimal(price_min)),
        price_max=None if price_max is None else decimal_to_cents(Decimal(price_max)),
        include_past=include_past,
    )
    events, total = service.search(filters, page, page_size)
    return event_page(events, total, page, page_size, clock)


@router.get("/{event_id}", response_model=EventOut)
def get_event(
    event_id: int, service: EventService = Depends(get_event_service), clock: Clock = Depends(get_clock)
):
    return event_out(service.get(event_id), clock)


@router.post(
    "", response_model=EventOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_admin)]
)
def create_event(
    body: EventCreate, service: EventService = Depends(get_event_service), clock: Clock = Depends(get_clock)
):
    return event_out(service.create(body.to_service_data()), clock)


@router.put("/{event_id}", response_model=EventOut, dependencies=[Depends(require_admin)])
def update_event(
    event_id: int,
    body: EventUpdate,
    service: EventService = Depends(get_event_service),
    clock: Clock = Depends(get_clock),
):
    return event_out(service.update(event_id, body.to_service_data()), clock)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_admin)])
def delete_event(event_id: int, service: EventService = Depends(get_event_service)):
    service.delete(event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{event_id}/add-seats", response_model=EventOut, dependencies=[Depends(require_admin)])
def add_seats(
    event_id: int,
    body: AddSeatsIn,
    service: EventService = Depends(get_event_service),
    clock: Clock = Depends(get_clock),
):
    return event_out(service.add_seats(event_id, body.seats), clock)


@router.post("/{event_id}/book", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def book_event(
    event_id: int,
    body: BookIn,
    user: User = Depends(get_current_user),
    service: BookingService = Depends(get_booking_service),
):
    return booking_out(service.book(user.id, event_id, body.tickets), service)
