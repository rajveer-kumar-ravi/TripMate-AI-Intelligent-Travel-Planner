def _register_and_login(client, name: str, email: str, password: str = "Secret123!"):
    reg = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": password, "default_currency": "USD"},
    )
    assert reg.status_code == 201, reg.text
    token = reg.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, reg.json()["user"]


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["db_mode"] == "mongomock"


def test_auth_and_authorization_isolation(client):
    headers_a, _ = _register_and_login(client, "Alice", "alice@example.com")
    headers_b, _ = _register_and_login(client, "Bob", "bob@example.com")

    # Alice creates a trip
    trip_res = client.post(
        "/api/trips",
        headers=headers_a,
        json={
            "name": "Alice Alpine Trip",
            "start_date": "2026-07-01",
            "end_date": "2026-07-03",
            "budget": 1000.0,
            "currency": "USD",
            "preferences": ["Nature"],
            "companions": ["Solo"],
        },
    )
    assert trip_res.status_code == 201
    trip_id = trip_res.json()["id"]

    # Bob cannot read, update, or delete Alice's trip
    assert client.get(f"/api/trips/{trip_id}", headers=headers_b).status_code == 403
    assert client.put(f"/api/trips/{trip_id}", headers=headers_b, json={"name": "Hacked"}).status_code == 403
    assert client.delete(f"/api/trips/{trip_id}", headers=headers_b).status_code == 403
    assert client.get(f"/api/trips/{trip_id}/budget", headers=headers_b).status_code == 403
    assert client.get("/api/trips", headers=headers_b).json() == []


def test_budget_calculations_zero_and_over_budget(client):
    headers, _ = _register_and_login(client, "Budget Tester", "budget@example.com")

    # Zero-budget trip must handle division safely
    zero_trip = client.post(
        "/api/trips",
        headers=headers,
        json={
            "name": "Zero Budget Trip",
            "start_date": "2026-08-01",
            "end_date": "2026-08-01",
            "budget": 0.0,
            "currency": "USD",
        },
    ).json()
    zero_budget = client.get(f"/api/trips/{zero_trip['id']}/budget", headers=headers).json()
    assert zero_budget["budget_utilization"] == 0.0
    assert zero_budget["remaining_budget"] == 0.0
    assert zero_budget["is_over_budget"] is False

    # Funded trip budget tracking
    trip = client.post(
        "/api/trips",
        headers=headers,
        json={
            "name": "Budgeted Trip",
            "start_date": "2026-08-10",
            "end_date": "2026-08-11",
            "budget": 500.0,
            "currency": "USD",
        },
    ).json()
    trip_id = trip["id"]
    itinerary = client.get(f"/api/trips/{trip_id}/itinerary", headers=headers).json()
    day1_id = itinerary["days"][0]["id"]

    act1 = client.post(
        f"/api/days/{day1_id}/activities",
        headers=headers,
        json={
            "title": "Boutique Hotel",
            "start_time": "14:00",
            "end_time": "15:00",
            "estimated_cost": 300.0,
            "actual_cost": 320.0,
            "expense_category": "accommodation",
        },
    )
    assert act1.status_code == 201
    act1_id = act1.json()["id"]

    act2 = client.post(
        f"/api/days/{day1_id}/activities",
        headers=headers,
        json={
            "title": "Guided Glacier Tour",
            "start_time": "16:00",
            "end_time": "18:00",
            "estimated_cost": 150.0,
            "actual_cost": 230.0,
            "expense_category": "activities",
        },
    )
    assert act2.status_code == 201

    budget = client.get(f"/api/trips/{trip_id}/budget", headers=headers).json()
    assert budget["total_estimated"] == 450.0
    assert budget["total_actual"] == 550.0
    assert budget["remaining_budget"] == -50.0
    assert budget["budget_utilization"] == 110.0
    assert budget["is_over_budget"] is True
    assert budget["warning_level"] == "exceeded"

    # Update actual cost down and verify server recalculation
    client.put(f"/api/activities/{act1_id}", headers=headers, json={"actual_cost": 200.0})
    updated_budget = client.get(f"/api/trips/{trip_id}/budget", headers=headers).json()
    assert updated_budget["total_actual"] == 430.0
    assert updated_budget["remaining_budget"] == 70.0
    assert updated_budget["budget_utilization"] == 86.0
    assert updated_budget["warning_level"] == "caution"


def test_destinations_itinerary_ai_optimizer_and_documents(client):
    headers_a, _ = _register_and_login(client, "Traveler", "traveler@example.com")
    headers_b, _ = _register_and_login(client, "Intruder", "intruder@example.com")

    # Seed Kashmir demo trip for user A
    demo_res = client.post("/api/trips/demo", headers=headers_a)
    assert demo_res.status_code == 201
    trip_id = demo_res.json()["id"]
    assert demo_res.json()["destinations_count"] == 5
    assert demo_res.json()["days_count"] == 4

    # Intruder cannot access demo trip or documents
    assert client.get(f"/api/trips/{trip_id}/documents", headers=headers_b).status_code == 403

    # Add destination manually
    dest_res = client.post(
        f"/api/trips/{trip_id}/destinations",
        headers=headers_a,
        json={
            "name": "Shankaracharya Temple",
            "address": "Srinagar, J&K",
            "latitude": 34.0793,
            "longitude": 74.8434,
            "category": "culture",
            "user_rating": 4.8,
            "notes": "Morning viewpoint",
            "estimated_expense": 15.0,
        },
    )
    assert dest_res.status_code == 201
    dest_id = dest_res.json()["id"]

    # Chatbot fallback must respond and persist history without mutating itinerary
    before_itinerary = client.get(f"/api/trips/{trip_id}/itinerary", headers=headers_a).json()
    chat_res = client.post(
        "/api/ai/chat",
        headers=headers_a,
        json={"message": "Suggest restaurants near Dal Lake", "trip_id": trip_id},
    )
    assert chat_res.status_code == 200
    chat_body = chat_res.json()
    assert len(chat_body["messages"]) == 2
    assert len(chat_body["messages"][1]["suggested_activities"]) >= 1
    after_itinerary = client.get(f"/api/trips/{trip_id}/itinerary", headers=headers_a).json()
    assert len(before_itinerary["days"]) == len(after_itinerary["days"])

    # AI Optimizer returns preview without mutating DB; apply requires confirmed=True
    opt_res = client.post(
        "/api/ai/optimize-itinerary",
        headers=headers_a,
        json={"trip_id": trip_id, "focus": "proximity"},
    )
    assert opt_res.status_code == 200
    opt_body = opt_res.json()
    assert len(opt_body["optimized_days"]) == 4

    unconfirmed = client.post(
        "/api/ai/optimize-itinerary/apply",
        headers=headers_a,
        json={
            "trip_id": trip_id,
            "confirmed": False,
            "optimized_days": opt_body["optimized_days"],
        },
    )
    assert unconfirmed.status_code == 400

    confirmed = client.post(
        "/api/ai/optimize-itinerary/apply",
        headers=headers_a,
        json={
            "trip_id": trip_id,
            "confirmed": True,
            "optimized_days": opt_body["optimized_days"],
        },
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["applied"] is True

    # Document upload, download, authorization check, delete
    up_res = client.post(
        f"/api/trips/{trip_id}/documents",
        headers=headers_a,
        data={"document_type": "flight_ticket", "notes": "Srinagar flight"},
        files={"file": ("flight_ticket.pdf", b"%PDF-1.4 sample ticket", "application/pdf")},
    )
    assert up_res.status_code == 201
    doc_id = up_res.json()["id"]

    assert client.get(f"/api/documents/{doc_id}/download", headers=headers_b).status_code == 403
    dl_res = client.get(f"/api/documents/{doc_id}/download", headers=headers_a)
    assert dl_res.status_code == 200
    assert b"%PDF-1.4" in dl_res.content

    assert client.delete(f"/api/documents/{doc_id}", headers=headers_b).status_code == 403
    assert client.delete(f"/api/documents/{doc_id}", headers=headers_a).status_code == 200

    # Delete destination
    assert client.delete(f"/api/destinations/{dest_id}", headers=headers_a).status_code == 200


def test_places_search_fallback(client):
    headers, _ = _register_and_login(client, "Explorer", "explorer@example.com")
    res = client.get("/api/places/search?q=Dal+Lake", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert len(body["results"]) >= 1
    assert body["results"][0]["name"]
    assert body["results"][0]["provider"] in {"google_places", "openstreetmap_nominatim", "offline_fallback"}


def test_itinerary_reorder_conflicts_dashboard_and_analytics(client):
    headers, _ = _register_and_login(client, "Planner", "planner@example.com")

    trip = client.post(
        "/api/trips",
        headers=headers,
        json={
            "name": "Planner Integration Trip",
            "start_date": "2026-09-01",
            "end_date": "2026-09-02",
            "budget": 800.0,
            "currency": "USD",
        },
    ).json()
    trip_id = trip["id"]

    # Add destination & verify trip itinerary days were created automatically
    itin = client.get(f"/api/trips/{trip_id}/itinerary", headers=headers).json()
    assert len(itin["days"]) == 2
    day1_id = itin["days"][0]["id"]

    # Add overlapping activities to trigger conflict detection in AI optimizer
    a1 = client.post(
        f"/api/days/{day1_id}/activities",
        headers=headers,
        json={
            "title": "Morning Walk",
            "start_time": "09:00",
            "end_time": "11:00",
            "estimated_cost": 40.0,
            "actual_cost": 35.0,
            "expense_category": "activities",
        },
    ).json()
    a2 = client.post(
        f"/api/days/{day1_id}/activities",
        headers=headers,
        json={
            "title": "Overlapping Brunch",
            "start_time": "10:30",
            "end_time": "12:00",
            "estimated_cost": 30.0,
            "actual_cost": 28.0,
            "expense_category": "food",
        },
    ).json()

    # Reorder activities
    reorder_res = client.put(
        f"/api/days/{day1_id}/reorder",
        headers=headers,
        json={"activity_ids": [a2["id"], a1["id"]]},
    )
    assert reorder_res.status_code == 200
    assert reorder_res.json()[0]["id"] == a2["id"]

    # Optimizer must detect the 10:30 overlap
    opt = client.post(
        "/api/ai/optimize-itinerary",
        headers=headers,
        json={"trip_id": trip_id, "focus": "balanced"},
    ).json()
    assert len(opt["conflicts_detected"]) >= 1

    # Dashboard & Global Analytics must reflect server-side calculations
    dash = client.get("/api/dashboard", headers=headers).json()
    assert dash["total_trips"] == 1
    assert dash["total_planned_budget"] == 800.0
    assert dash["total_actual_spending"] == 63.0

    analytics = client.get("/api/analytics", headers=headers).json()
    assert analytics["total_estimated"] == 70.0
    assert analytics["total_actual"] == 63.0
    assert analytics["remaining_budget"] == 737.0

