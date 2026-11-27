from datetime import datetime, timedelta, timezone
import requests
from tests.test_api import auth_headers, client, register_and_login
from app.extensions import db
from app.models import AdminRole, SosIncident, Trip, TripLocation


def test_location_autocomplete_partial_proximity_recents_favourites_and_outage(client, monkeypatch):
    _, token, _ = register_and_login(client, "loc@paathai.in", "Location Tester")

    # 1. Provider outage with no matching favourites/recents returns honest 503
    def fail_get(*args, **kwargs):
        raise requests.RequestException("Upstream offline")

    monkeypatch.setattr("app.routes.providers.requests.get", fail_get)
    down = client.get("/api/v1/locations/autocomplete?q=Luck", headers=auth_headers(token))
    assert down.status_code == 503
    assert down.get_json()["error"]["code"] == "geocoding_unavailable"

    # 2. Save a favourite place (Home)
    fav = client.post(
        "/api/v1/locations/favourites",
        headers=auth_headers(token),
        json={
            "label": "Home",
            "address": "Gomti Nagar, Lucknow",
            "latitude": 26.8467,
            "longitude": 80.9462,
            "category": "home",
            "city": "Lucknow",
        },
    )
    assert fav.status_code == 201
    fav_id = fav.get_json()["data"]["id"]

    # 3. Mock Photon autocomplete returning Lucknow places
    class FakePhotonResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "features": [
                    {
                        "properties": {"name": "Lucknow Junction", "city": "Lucknow", "country": "India", "osm_key": "railway", "osm_value": "station"},
                        "geometry": {"coordinates": [80.9191, 26.8318]},
                    },
                    {
                        "properties": {"name": "Chaudhary Charan Singh Airport", "city": "Lucknow", "country": "India", "osm_key": "aeroway", "osm_value": "aerodrome"},
                        "geometry": {"coordinates": [80.8893, 26.7606]},
                    },
                ]
            }

    monkeypatch.setattr("app.routes.providers.requests.get", lambda *a, **kw: FakePhotonResp())

    # 1-character query works
    one_char = client.get("/api/v1/locations/autocomplete?q=L&lat=26.8467&lon=80.9462", headers=auth_headers(token))
    assert one_char.status_code == 200
    assert len(one_char.get_json()["data"]["suggestions"]) >= 1

    # Partial query "Luck" returns Home favourite + railway station + airport with icons & distance
    partial = client.get("/api/v1/locations/autocomplete?q=Luck&lat=26.8467&lon=80.9462", headers=auth_headers(token))
    assert partial.status_code == 200
    sugs = partial.get_json()["data"]["suggestions"]
    assert any(s["source"] == "favourite" and s["place_type"] == "home" for s in sugs)
    assert any(s["place_type"] == "railway_station" for s in sugs)
    assert any(s["place_type"] == "airport" for s in sugs)
    assert all(s["distance_km"] is not None for s in sugs)

    # Record recent & delete favourite
    rec = client.post(
        "/api/v1/locations/recent",
        headers=auth_headers(token),
        json={
            "query_text": "Luck",
            "display_name": "Lucknow Junction, Lucknow, India",
            "place_type": "railway_station",
            "latitude": 26.8318,
            "longitude": 80.9191,
        },
    )
    assert rec.status_code == 201
    assert len(client.get("/api/v1/locations/recent", headers=auth_headers(token)).get_json()["data"]) == 1
    assert client.delete(f"/api/v1/locations/favourites/{fav_id}", headers=auth_headers(token)).status_code == 200


def test_route_comparison_accessibility_and_nearby_safe_places(client, monkeypatch):
    _, token, _ = register_and_login(client, "compare@paathai.in", "Compare User")

    # Enable accessibility flags
    pref = client.put(
        "/api/v1/users/preferences",
        headers=auth_headers(token),
        json={"avoid_stairs": True, "wheelchair_friendly": True, "preferred_modes": ["walking", "public_transit", "car"]},
    )
    assert pref.status_code == 200
    assert pref.get_json()["data"]["wheelchair_friendly"] is True

    class FakeOSRMResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "code": "Ok",
                "routes": [
                    {
                        "distance": 3200,
                        "duration": 600,
                        "geometry": {"coordinates": [[77.5946, 12.9716], [77.6100, 12.9600], [77.6245, 12.9352]]},
                    }
                ],
            }

    monkeypatch.setattr("app.routes.providers.requests.get", lambda *a, **kw: FakeOSRMResp())
    res = client.post(
        "/api/v1/routes/alternatives",
        headers=auth_headers(token),
        json={"origin_lat": 12.9716, "origin_lng": 77.5946, "dest_lat": 12.9352, "dest_lng": 77.6245, "modes": ["walking", "public_transit", "car"]},
    )
    assert res.status_code == 200
    alts = res.get_json()["data"]["alternatives"]
    all_tags = {tag for a in alts for tag in a["recommended_categories"]}
    assert {"fastest", "safest", "cheapest", "greenest", "balanced"}.issubset(all_tags)

    transit = next(a for a in alts if a["transport_mode"] == "public_transit")
    assert transit["cost_estimate"]["estimated_inr"] is None
    assert transit["cost_estimate"]["data_available"] is False
    assert "Accessibility data unavailable" in transit["accessibility"]["message"]

    # Mock Overpass safe places
    class FakeOverpassResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "elements": [
                    {"id": 101, "lat": 12.9720, "lon": 77.5950, "tags": {"amenity": "hospital", "name": "City General Hospital"}},
                    {"id": 102, "lat": 12.9730, "lon": 77.5960, "tags": {"amenity": "police", "name": "Central Police Station", "opening_hours": "24/7"}},
                ]
            }

    monkeypatch.setattr("app.routes.providers.requests.post", lambda *a, **kw: FakeOverpassResp())
    places_res = client.get("/api/v1/places/nearby?lat=12.9716&lon=77.5946&category=all", headers=auth_headers(token))
    assert places_res.status_code == 200
    places = places_res.get_json()["data"]["places"]
    hosp = next(p for p in places if p["name"] == "City General Hospital")
    pol = next(p for p in places if p["name"] == "Central Police Station")
    assert hosp["hours_verified"] is False
    assert hosp["is_24_7"] is False
    assert pol["is_24_7"] is True


def test_journey_guardian_and_offline_sync_and_voice_assistant(client):
    user, token, _ = register_and_login(client, "guardian@paathai.in", "Guardian User")

    # Configure guardian settings
    g_put = client.put(
        "/api/v1/safety/guardian/settings",
        headers=auth_headers(token),
        json={"stop_threshold_minutes": 5, "delay_threshold_minutes": 10, "escalate_to_trusted_contacts": True},
    )
    assert g_put.status_code == 200

    # Start trip and simulate stationary GPS + delayed arrival + deviation
    trip_id = client.post(
        "/api/v1/trips/start",
        headers=auth_headers(token),
        json={
            "transport_mode": "walking",
            "origin_lat": 12.9716,
            "origin_lng": 77.5946,
            "dest_lat": 12.9800,
            "dest_lng": 77.6000,
            "planned_distance_km": 1.2,
            "planned_duration_min": 10,
        },
    ).get_json()["data"]["id"]

    with client.application.app_context():
        t = db.session.get(Trip, trip_id)
        t.started_at = datetime.now(timezone.utc) - timedelta(minutes=30)
        db.session.add(TripLocation(trip_id=trip_id, latitude=12.9716, longitude=77.5946, recorded_at=datetime.now(timezone.utc) - timedelta(minutes=12)))
        db.session.add(TripLocation(trip_id=trip_id, latitude=12.9716, longitude=77.5946, recorded_at=datetime.now(timezone.utc) - timedelta(minutes=1)))
        db.session.commit()

    eval1 = client.post(
        "/api/v1/safety/guardian/evaluate",
        headers=auth_headers(token),
        json={"trip_id": trip_id, "current_lat": 13.2000, "current_lng": 77.9000},
    )
    assert eval1.status_code == 200
    alerts = eval1.get_json()["data"]["alerts"]
    types = {a["alert_type"] for a in alerts}
    assert {"route_deviation", "unexpected_stop", "arrival_delay"}.issubset(types)

    # Second evaluation does not duplicate alerts
    eval2 = client.post(
        "/api/v1/safety/guardian/evaluate",
        headers=auth_headers(token),
        json={"trip_id": trip_id, "current_lat": 13.2000, "current_lng": 77.9000},
    )
    assert len(eval2.get_json()["data"]["alerts"]) == len(alerts)

    # Confirm safe check-in
    checkin = client.post(
        "/api/v1/safety/guardian/check-in",
        headers=auth_headers(token),
        json={"alert_id": alerts[0]["id"], "response": "safe"},
    )
    assert checkin.status_code == 200
    assert checkin.get_json()["data"]["status"] == "confirmed_safe"

    # Offline batch sync idempotency
    sync1 = client.post(
        "/api/v1/sync/batch",
        headers=auth_headers(token),
        json={
            "events": [
                {
                    "client_event_id": "offline-rep-001",
                    "event_type": "hazard_report",
                    "payload": {"category": "pothole", "severity": "high", "description": "Offline pothole report", "latitude": 12.97, "longitude": 77.59},
                },
                {
                    "client_event_id": "offline-exp-001",
                    "event_type": "expense",
                    "payload": {"category": "public_transit", "description": "Metro ticket", "actual_cost_inr": 45},
                },
            ]
        },
    )
    assert sync1.status_code == 200
    assert all(r["status"] == "synced" for r in sync1.get_json()["data"]["results"])

    sync_replay = client.post(
        "/api/v1/sync/batch",
        headers=auth_headers(token),
        json={
            "events": [
                {
                    "client_event_id": "offline-rep-001",
                    "event_type": "hazard_report",
                    "payload": {"category": "pothole", "severity": "high", "description": "Offline pothole report", "latitude": 12.97, "longitude": 77.59},
                }
            ]
        },
    )
    assert sync_replay.get_json()["data"]["results"][0]["status"] == "already_synced"

    # Voice assistant bilingual & SOS safety guard
    va_hosp = client.post("/api/v1/assistant/interpret", headers=auth_headers(token), json={"utterance": "Nearest hospital batao"})
    assert va_hosp.status_code == 200
    assert va_hosp.get_json()["data"]["intent"] == "nearby_safe_places"

    va_sos = client.post("/api/v1/assistant/interpret", headers=auth_headers(token), json={"utterance": "help emergency police"})
    assert va_sos.status_code == 200
    assert va_sos.get_json()["data"]["auto_triggered_sos"] is False
    assert va_sos.get_json()["data"]["requires_confirmation"] is True
    with client.application.app_context():
        assert SosIncident.query.filter_by(user_id=user["id"]).count() == 0


def test_budget_road_ai_challenges_and_admin_analytics(client):
    user, token, _ = register_and_login(client, "budget@paathai.in", "Eco Challenger")
    admin_u, admin_t, _ = register_and_login(client, "super@paathai.in", "Super Admin")
    with client.application.app_context():
        db.session.add(AdminRole(user_id=admin_u["id"], role="super_admin"))
        db.session.commit()

    # Budget & Expenses
    assert client.put("/api/v1/budget", headers=auth_headers(token), json={"period": "weekly", "budget_inr": 500}).status_code == 200
    exp = client.post(
        "/api/v1/expenses",
        headers=auth_headers(token),
        json={"category": "fuel", "description": "Petrol refill", "estimated_cost_inr": 100, "actual_cost_inr": 120},
    )
    assert exp.status_code == 201
    bsum = client.get("/api/v1/budget", headers=auth_headers(token)).get_json()["data"]
    assert bsum["weekly"]["actual_inr"] == 120.0
    assert bsum["remaining_inr"] == 380.0

    # AI Draft classification requires confirmation
    draft = client.post(
        "/api/v1/reports/classify-draft",
        headers=auth_headers(token),
        json={"description": "Heavy waterlogging near underpass rain drain"},
    ).get_json()["data"]
    assert draft["suggested_category"] == "waterlogging"
    assert draft["requires_user_confirmation"] is True

    rep = client.post(
        "/api/v1/reports",
        headers=auth_headers(token),
        json={
            "category": "waterlogging",
            "severity": "high",
            "description": "Heavy waterlogging near underpass",
            "latitude": 12.9716,
            "longitude": 77.5946,
            "ai_suggested_category": "waterlogging",
            "ai_confidence": 0.78,
            "ai_user_confirmed": True,
        },
    )
    assert rep.status_code == 201

    # Challenges: join -> claim blocked before target -> complete qualifying trip -> claim once (no duplicate)
    ch_list = client.get("/api/v1/challenges", headers=auth_headers(token)).get_json()["data"]
    walk_ch = next(c for c in ch_list if c["code"] == "weekly_walk_10km")
    assert client.post(f"/api/v1/challenges/{walk_ch['id']}/join", headers=auth_headers(token)).status_code == 201
    assert client.post(f"/api/v1/challenges/{walk_ch['id']}/claim", headers=auth_headers(token)).status_code == 400

    # Create verified completed 10.5 km walking trip directly
    with client.application.app_context():
        db.session.add(
            Trip(
                user_id=user["id"],
                transport_mode="walking",
                status="completed",
                origin_lat=12.9,
                origin_lng=77.5,
                dest_lat=12.95,
                dest_lng=77.55,
                actual_distance_km=10.5,
                actual_duration_min=110.0,
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.session.commit()

    claim1 = client.post(f"/api/v1/challenges/{walk_ch['id']}/claim", headers=auth_headers(token))
    assert claim1.status_code == 200
    assert claim1.get_json()["data"]["points_awarded"] == walk_ch["reward_points"]
    bal = claim1.get_json()["data"]["points_balance"]

    # Replay claim does not award duplicate points
    claim2 = client.post(f"/api/v1/challenges/{walk_ch['id']}/claim", headers=auth_headers(token))
    assert claim2.get_json()["data"]["points_awarded"] == 0
    assert claim2.get_json()["data"]["points_balance"] == bal

    # Admin analytics upgraded fields
    adm = client.get("/api/v1/admin/analytics", headers=auth_headers(admin_t)).get_json()["data"]
    assert adm["ai_assisted_reports"] == 1
    assert "waterlogging" in adm["hazard_categories"]
    assert adm["mode_breakdown"]["walking"] == 1
