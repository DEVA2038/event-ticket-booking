from datetime import timedelta


def book(client, headers, event_id, tickets):
    return client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)


def test_booking_returns_record_with_locked_decimal_total(client, register, make_event, seats_of):
    event = make_event(available_seats=10, ticket_price_cents=2500)
    r = book(client, register(), event.id, 3)
    assert r.status_code == 201
    body = r.json()
    assert body["ticket_quantity"] == 3
    assert body["price_per_ticket"] == "25.00" and body["total_price"] == "75.00"
    assert body["status"] == "confirmed" and body["can_cancel"] is True
    assert body["event"]["id"] == event.id and "cancelled_at" in body and "booked_at" in body
    assert seats_of(event.id) == 7


def test_booking_requires_authentication(client, make_event):
    event = make_event()
    assert client.post(f"/api/events/{event.id}/book", json={"tickets": 1}).status_code == 401


def test_invalid_ticket_counts_are_rejected_without_changing_seats(client, register, make_event, seats_of):
    event = make_event(available_seats=10)
    headers = register()
    for bad in (0, -2, 2.5, "2", None):
        assert book(client, headers, event.id, bad).status_code == 422
    assert seats_of(event.id) == 10


def test_too_many_tickets_is_conflict(client, register, make_event, seats_of):
    event = make_event(available_seats=2)
    r = book(client, register(), event.id, 3)
    assert r.status_code == 409 and r.json()["code"] == "insufficient_seats"
    assert seats_of(event.id) == 2


def test_past_event_cannot_be_booked(client, register, make_event, clock):
    event = make_event(event_datetime=clock.now - timedelta(minutes=1))
    r = book(client, register(), event.id, 1)
    assert r.status_code == 409 and r.json()["code"] == "event_already_started"


def test_booking_unknown_event_is_404(client, register):
    assert book(client, register(), 999, 1).status_code == 404


def test_my_bookings_lists_only_the_callers_bookings(client, register, make_event):
    event = make_event()
    alice, bob = register(email="alice@example.com"), register(email="bob@example.com")
    book(client, alice, event.id, 1)
    book(client, bob, event.id, 2)
    mine = client.get("/api/bookings/me", headers=alice).json()
    assert len(mine) == 1 and mine[0]["ticket_quantity"] == 1


def test_booking_details_are_visible_to_the_owner_only(client, register, make_event):
    event = make_event()
    alice, bob = register(email="alice@example.com"), register(email="bob@example.com")
    booking_id = book(client, alice, event.id, 2).json()["id"]
    assert client.get(f"/api/bookings/{booking_id}", headers=alice).json()["ticket_quantity"] == 2
    assert client.get(f"/api/bookings/{booking_id}", headers=bob).status_code == 403
    assert client.get(f"/api/bookings/{booking_id}").status_code == 401
    assert client.get("/api/bookings/999", headers=alice).status_code == 404


def test_cancel_restores_seats_and_marks_cancelled(client, register, make_event, seats_of):
    event = make_event(available_seats=10)
    headers = register()
    booking_id = book(client, headers, event.id, 4).json()["id"]
    r = client.post(f"/api/bookings/{booking_id}/cancel", headers=headers)
    assert r.status_code == 200
    assert r.json()["status"] == "cancelled" and r.json()["can_cancel"] is False
    assert r.json()["cancelled_at"] is not None
    assert seats_of(event.id) == 10


def test_cancel_twice_is_conflict(client, register, make_event, seats_of):
    event = make_event(available_seats=10)
    headers = register()
    booking_id = book(client, headers, event.id, 4).json()["id"]
    client.post(f"/api/bookings/{booking_id}/cancel", headers=headers)
    again = client.post(f"/api/bookings/{booking_id}/cancel", headers=headers)
    assert again.status_code == 409 and again.json()["code"] == "booking_already_cancelled"
    assert seats_of(event.id) == 10


def test_another_user_cannot_cancel(client, register, make_event, seats_of):
    event = make_event(available_seats=10)
    booking_id = book(client, register(email="a@example.com"), event.id, 2).json()["id"]
    r = client.post(f"/api/bookings/{booking_id}/cancel", headers=register(email="b@example.com"))
    assert r.status_code == 403 and r.json()["code"] == "not_booking_owner"
    assert seats_of(event.id) == 8


def test_cancel_after_start_is_rejected(client, register, make_event, clock):
    event = make_event(event_datetime=clock.now + timedelta(hours=1))
    headers = register()
    booking_id = book(client, headers, event.id, 1).json()["id"]
    clock.advance(hours=2)
    r = client.post(f"/api/bookings/{booking_id}/cancel", headers=headers)
    assert r.status_code == 409 and r.json()["code"] == "event_already_started"
    assert client.get("/api/bookings/me", headers=headers).json()[0]["can_cancel"] is False


def test_cancel_unknown_booking_is_404(client, register):
    assert client.post("/api/bookings/999/cancel", headers=register()).status_code == 404


def test_full_flow_keeps_seat_counts_consistent(client, register, admin_headers, make_event, seats_of):
    event = make_event(available_seats=10)
    headers = register()
    first = book(client, headers, event.id, 3).json()["id"]
    book(client, headers, event.id, 2)
    assert seats_of(event.id) == 5
    client.post(f"/api/bookings/{first}/cancel", headers=headers)
    assert seats_of(event.id) == 8
    client.post(f"/api/events/{event.id}/add-seats", json={"seats": 10}, headers=admin_headers)
    detail = client.get(f"/api/events/{event.id}").json()
    assert detail["available_seats"] == 18 and detail["total_seats"] == 20
