from fastapi import APIRouter, Depends

from app.deps import get_booking_service, get_current_user
from app.models import User
from app.schemas import BookingOut
from app.services.booking_service import BookingService

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


def booking_out(booking, service: BookingService) -> BookingOut:
    out = BookingOut.model_validate(booking)
    out.can_cancel = service.is_cancellable(booking)
    return out


@router.get("/me", response_model=list[BookingOut])
def my_bookings(
    user: User = Depends(get_current_user), service: BookingService = Depends(get_booking_service)
):
    return [booking_out(b, service) for b in service.list_for_user(user.id)]


@router.get("/{booking_id}", response_model=BookingOut)
def booking_details(
    booking_id: int,
    user: User = Depends(get_current_user),
    service: BookingService = Depends(get_booking_service),
):
    return booking_out(service.get_for_user(user.id, booking_id), service)


@router.post("/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(
    booking_id: int,
    user: User = Depends(get_current_user),
    service: BookingService = Depends(get_booking_service),
):
    return booking_out(service.cancel(user.id, booking_id), service)
