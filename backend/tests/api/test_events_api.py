from datetime import timedelta


def payload(clock, **overrides):
    data = {
        "event_code": "ev-100",
        "name": "Spring Gala",
        "description": "An evening of music",
        "venue": "City Hall",
        "category": "Concert",
        "event_datetime": (clock.now + timedelta(days=5)).isoformat(),
        "ticket_price": "40.00",
        "total_seats": 100,
    }
    data.update(overrides)
    return data


# ---- create / permissions ----------------------------------------------
def test_admin_can_create_event_and_fields_are_normalised(client, admin_headers, clock):
    r = client.post("/api/events", json=payload(clock), headers=admin_headers)
    assert r.status_code == 201
    body = r.json()
    assert body["event_code"] == "EV-100" and body["category"] == "concert"
    assert body["ticket_price"] == "40.00"  # Decimal string, never a float
    assert body["total_seats"] == 100 and body["available_seats"] == 100
    assert body["event_datetime"].endswith("Z")
    assert body["sold_out"] is False and body["has_started"] is False
    assert "ticket_price_cents" not in body and "password" not in r.text


def test_price_accepts_numbers_and_strings_but_keeps_two_decimals(client, admin_headers, clock):
    r = client.post("/api/events", json=payload(clock, ticket_price="19.9"), headers=admin_headers)
    assert r.status_code == 201 and r.json()["ticket_price"] == "19.90"


def test_unauthenticated_user_cannot_create_event(client, clock):
    assert client.post("/api/events", json=payload(clock)).status_code == 401


def test_regular_user_cannot_create_update_delete_or_add_seats(client, register, admin_headers, clock):
    event_id = client.post("/api/events", json=payload(clock), headers=admin_headers).json()["id"]
    user = register()
    assert client.post("/api/events", json=payload(clock, event_code="X"), headers=user).status_code == 403
    assert client.put(f"/api/events/{event_id}", json={"name": "Hax"}, headers=user).status_code == 403
    assert client.delete(f"/api/events/{event_id}", headers=user).status_code == 403
    assert (
        client.post(f"/api/events/{event_id}/add-seats", json={"seats": 5}, headers=user).status_code == 403
    )


def test_duplicate_code_is_rejected_on_create_and_update(client, admin_headers, clock):
    client.post("/api/events", json=payload(clock, event_code="A-1"), headers=admin_headers)
    second = client.post("/api/events", json=payload(clock, event_code="B-1"), headers=admin_headers).json()

    dup_create = client.post("/api/events", json=payload(clock, event_code="a-1"), headers=admin_headers)
    dup_update = client.put(f"/api/events/{second['id']}", json={"event_code": "A-1"}, headers=admin_headers)

    assert dup_create.status_code == dup_update.status_code == 409
    assert dup_create.json()["code"] == "duplicate_event_code"


def test_create_validates_payload(client, admin_headers, clock):
    bad_payloads = [
        payload(clock, ticket_price="-1"),
        payload(clock, ticket_price="10.999"),
        payload(clock, ticket_price="abc"),
        payload(clock, total_seats=0),
        payload(clock, total_seats=-5),
        payload(clock, total_seats=2.5),
        payload(clock, name=""),
        payload(clock, event_datetime="not-a-date"),
    ]
    for bad in bad_payloads:
        assert client.post("/api/events", json=bad, headers=admin_headers).status_code == 422, bad


def test_create_rejects_a_date_in_the_past(client, admin_headers, clock):
    r = client.post(
        "/api/events",
        json=payload(clock, event_datetime=(clock.now - timedelta(days=1)).isoformat()),
        headers=admin_headers,
    )
    assert r.status_code == 422 and r.json()["code"] == "invalid_event_data"


# ---- update / delete / seats -------------------------------------------
def test_admin_can_update_event_but_not_seats_directly(client, admin_headers, clock):
    event_id = client.post("/api/events", json=payload(clock), headers=admin_headers).json()["id"]
    ok = client.put(
        f"/api/events/{event_id}", json={"name": "Renamed", "ticket_price": "50.50"}, headers=admin_headers
    )
    assert ok.status_code == 200 and ok.json()["name"] == "Renamed" and ok.json()["ticket_price"] == "50.50"
    for forbidden in ({"available_seats": 9999}, {"total_seats": 9999}):
        assert client.put(f"/api/events/{event_id}", json=forbidden, headers=admin_headers).status_code == 422


def test_update_cannot_move_event_into_the_past(client, admin_headers, clock):
    event_id = client.post("/api/events", json=payload(clock), headers=admin_headers).json()["id"]
    r = client.put(
        f"/api/events/{event_id}",
        json={"event_datetime": (clock.now - timedelta(hours=1)).isoformat()},
        headers=admin_headers,
    )
    assert r.status_code == 422


def test_update_unknown_event_is_404(client, admin_headers):
    assert client.put("/api/events/999", json={"name": "x"}, headers=admin_headers).status_code == 404


def test_admin_can_delete_event(client, admin_headers, clock):
    event_id = client.post("/api/events", json=payload(clock), headers=admin_headers).json()["id"]
    assert client.delete(f"/api/events/{event_id}", headers=admin_headers).status_code == 204
    assert client.get(f"/api/events/{event_id}").status_code == 404


def test_delete_is_blocked_while_confirmed_bookings_exist(client, admin_headers, register, clock):
    event_id = client.post("/api/events", json=payload(clock), headers=admin_headers).json()["id"]
    client.post(f"/api/events/{event_id}/book", json={"tickets": 1}, headers=register())
    r = client.delete(f"/api/events/{event_id}", headers=admin_headers)
    assert r.status_code == 409 and r.json()["code"] == "event_has_bookings"


def test_add_seats(client, admin_headers, clock):
    event_id = client.post("/api/events", json=payload(clock, total_seats=10), headers=admin_headers).json()[
        "id"
    ]
    r = client.post(f"/api/events/{event_id}/add-seats", json={"seats": 50}, headers=admin_headers)
    assert r.status_code == 200
    assert r.json()["available_seats"] == 60 and r.json()["total_seats"] == 60


def test_add_seats_rejects_invalid_values(client, admin_headers, clock):
    event_id = client.post("/api/events", json=payload(clock, total_seats=10), headers=admin_headers).json()[
        "id"
    ]
    for bad in (0, -1, 2.5, "5"):
        r = client.post(f"/api/events/{event_id}/add-seats", json={"seats": bad}, headers=admin_headers)
        assert r.status_code == 422
    assert client.get(f"/api/events/{event_id}").json()["available_seats"] == 10


# ---- public reading, pagination, search --------------------------------
def test_events_can_be_browsed_without_logging_in(client, make_event):
    event = make_event()
    assert client.get("/api/events").status_code == 200
    detail = client.get(f"/api/events/{event.id}")
    assert detail.status_code == 200 and detail.json()["event_code"] == event.event_code
    assert client.get("/api/events/search").status_code == 200


def test_list_returns_only_upcoming_events_sorted_in_a_page_envelope(client, make_event, clock):
    later = make_event(event_datetime=clock.now + timedelta(days=9))
    sooner = make_event(event_datetime=clock.now + timedelta(days=1))
    make_event(event_datetime=clock.now - timedelta(days=1))
    body = client.get("/api/events").json()
    assert [e["id"] for e in body["items"]] == [sooner.id, later.id]
    assert body["total"] == 2 and body["page"] == 1 and body["pages"] == 1


def test_pagination_parameters(client, make_event, clock):
    for d in range(1, 6):
        make_event(event_datetime=clock.now + timedelta(days=d))
    body = client.get("/api/events", params={"page": 2, "page_size": 2}).json()
    assert len(body["items"]) == 2 and body["total"] == 5 and body["pages"] == 3 and body["page"] == 2
    assert client.get("/api/events", params={"page": 0}).status_code == 422
    assert client.get("/api/events", params={"page_size": 101}).status_code == 422


def test_unknown_event_is_404(client):
    assert client.get("/api/events/999").status_code == 404


def test_sold_out_flag(client, make_event):
    make_event(available_seats=0)
    assert client.get("/api/events").json()["items"][0]["sold_out"] is True


def test_search_filters_via_query_string(client, make_event, clock):
    jazz = make_event(
        name="Jazz Night",
        venue="Opera House",
        category="concert",
        ticket_price_cents=3000,
        event_datetime=clock.now + timedelta(days=2),
    )
    tech = make_event(
        name="Tech Summit",
        venue="Expo",
        category="conference",
        ticket_price_cents=9000,
        event_datetime=clock.now + timedelta(days=12),
    )

    def found(**params):
        r = client.get("/api/events/search", params=params)
        assert r.status_code == 200, r.text
        return [e["id"] for e in r.json()["items"]]

    assert found(q="jazz") == [jazz.id]
    assert found(venue="opera") == [jazz.id]
    assert found(category="concert") == [jazz.id]
    assert found(price_max="35.00") == [jazz.id]
    assert found(price_min="50", price_max="95.50") == [tech.id]
    assert found(date_to=(clock.now + timedelta(days=5)).isoformat()) == [jazz.id]
    assert found(date_from=(clock.now + timedelta(days=5)).isoformat()) == [tech.id]
    assert len(found()) == 2


def test_search_rejects_inverted_or_malformed_prices(client):
    assert (
        client.get("/api/events/search", params={"price_min": "9.00", "price_max": "1.00"}).status_code == 422
    )
    assert client.get("/api/events/search", params={"price_min": "abc"}).status_code == 422


def test_search_can_include_past_events_for_admin_views(client, make_event, clock):
    past = make_event(event_datetime=clock.now - timedelta(days=2))
    default = client.get("/api/events/search").json()["items"]
    with_past = client.get("/api/events/search", params={"include_past": True}).json()["items"]
    assert past.id not in [e["id"] for e in default]
    assert past.id in [e["id"] for e in with_past]
