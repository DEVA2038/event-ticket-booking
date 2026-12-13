"""Request/response models. Money crosses the API as Decimal strings, e.g. "25.00"."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StrictInt,
    StringConstraints,
    computed_field,
)

from app.clock import to_utc
from app.money import cents_to_decimal, decimal_to_cents

UtcDatetime = Annotated[datetime, AfterValidator(to_utc)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32, to_upper=True)]
Category = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40, to_lower=True)
]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
Price = Annotated[Decimal, Field(ge=0, le=Decimal("1000000"), max_digits=10, decimal_places=2)]


# ---- auth ---------------------------------------------------------------
class RegisterIn(BaseModel):
    email: EmailStr
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    password: str = Field(min_length=8, max_length=64)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=64)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    name: str
    role: Literal["user", "admin"]


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---- events -------------------------------------------------------------
class EventCreate(BaseModel):
    event_code: Code
    name: Text
    description: Description = ""
    venue: Text
    category: Category
    event_datetime: UtcDatetime
    ticket_price: Price
    total_seats: int = Field(ge=1, le=1_000_000)

    def to_service_data(self) -> dict:
        data = self.model_dump(exclude={"ticket_price"})
        data["ticket_price_cents"] = decimal_to_cents(self.ticket_price)
        return data


class EventUpdate(BaseModel):
    """Partial update. Seats change only via add-seats / bookings, so total_seats and
    available_seats are rejected (extra='forbid')."""

    model_config = ConfigDict(extra="forbid")
    event_code: Code | None = None
    name: Text | None = None
    description: Description | None = None
    venue: Text | None = None
    category: Category | None = None
    event_datetime: UtcDatetime | None = None
    ticket_price: Price | None = None

    def to_service_data(self) -> dict:
        data = self.model_dump(exclude_none=True, exclude={"ticket_price"})
        if self.ticket_price is not None:
            data["ticket_price_cents"] = decimal_to_cents(self.ticket_price)
        return data


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    event_code: str
    name: str
    description: str
    venue: str
    category: str
    event_datetime: datetime
    ticket_price_cents: int = Field(exclude=True)
    total_seats: int
    available_seats: int
    created_at: datetime
    updated_at: datetime
    has_started: bool = False
    sold_out: bool = False

    @computed_field
    @property
    def ticket_price(self) -> Decimal:
        return cents_to_decimal(self.ticket_price_cents)


class EventPage(BaseModel):
    items: list[EventOut]
    total: int
    page: int
    page_size: int
    pages: int


class BookIn(BaseModel):
    # StrictInt: 2.5 and "2" are rejected instead of silently coerced.
    tickets: StrictInt


class AddSeatsIn(BaseModel):
    seats: StrictInt


# ---- bookings -----------------------------------------------------------
class EventSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    event_code: str
    name: str
    venue: str
    category: str
    event_datetime: datetime


class BookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    event_id: int
    ticket_quantity: int
    price_per_ticket_cents: int = Field(exclude=True)
    total_price_cents: int = Field(exclude=True)
    status: Literal["confirmed", "cancelled"]
    booked_at: datetime
    cancelled_at: datetime | None
    event: EventSummary
    can_cancel: bool = False

    @computed_field
    @property
    def price_per_ticket(self) -> Decimal:
        return cents_to_decimal(self.price_per_ticket_cents)

    @computed_field
    @property
    def total_price(self) -> Decimal:
        return cents_to_decimal(self.total_price_cents)
