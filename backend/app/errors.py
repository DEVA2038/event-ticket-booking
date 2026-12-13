"""Domain errors. Each carries the HTTP status and a stable machine-readable code."""


class DomainError(Exception):
    status_code = 400
    code = "domain_error"

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class NotFound(DomainError):
    status_code, code = 404, "not_found"


class DuplicateEventCode(DomainError):
    status_code, code = 409, "duplicate_event_code"


class EmailAlreadyRegistered(DomainError):
    status_code, code = 409, "email_already_registered"


class InvalidTicketCount(DomainError):
    status_code, code = 422, "invalid_ticket_count"


class InvalidSeatCount(DomainError):
    status_code, code = 422, "invalid_seat_count"


class InvalidRange(DomainError):
    status_code, code = 422, "invalid_range"


class InvalidEventData(DomainError):
    status_code, code = 422, "invalid_event_data"


class InsufficientSeats(DomainError):
    status_code, code = 409, "insufficient_seats"


class EventAlreadyStarted(DomainError):
    status_code, code = 409, "event_already_started"


class EventHasBookings(DomainError):
    status_code, code = 409, "event_has_bookings"


class EventLocked(DomainError):
    status_code, code = 409, "event_locked"


class NotBookingOwner(DomainError):
    status_code, code = 403, "not_booking_owner"


class BookingAlreadyCancelled(DomainError):
    status_code, code = 409, "booking_already_cancelled"


class AuthenticationError(DomainError):
    status_code, code = 401, "authentication_failed"


class PermissionDenied(DomainError):
    status_code, code = 403, "permission_denied"


class RateLimited(DomainError):
    status_code, code = 429, "rate_limited"
