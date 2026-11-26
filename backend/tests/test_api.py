import io
import json
import pytest
from app import create_app
from app.common.rate_limit import rate_limiter
from app.config import TestConfig
from app.extensions import db
from app.models import AdminRole, Profile, Reward


@pytest.fixture()
def client():
    rate_limiter.reset()
    app = create_app(TestConfig)
    with app.app_context():
        yield app.test_client()
        db.session.remove()
        db.drop_all()


def register_and_login(client, email: str, full_name: str = "Aarav Sharma"):
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "full_name": full_name, "dpdp_consent": True},
    )
    assert res.status_code == 201, res.get_json()
    data = res.get_json()["data"]
    return data["user"], data["access_token"], data["refresh_token"]


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_health_and_emission_factors(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.get_json()
    assert body["success"] is True
    assert body["data"]["service"] == "paathai-api"

    ef = client.get("/api/v1/routes/emission-factors")
    assert ef.status_code == 200
    modes = {item["transport_mode"] for item in ef.get_json()["data"]}
    assert {"walking", "cycling", "public_transit", "two_wheeler", "car"}.issubset(modes)


def test_auth_lifecycle_and_protected_routes(client):
    # Unauthenticated access blocked
    assert client.get("/api/v1/users/me").status_code == 401

    # Consent required
    bad = client.post(
        "/api/v1/auth/register",
        json={"email": "noconsent@paathai.in", "password": "Password123!", "full_name": "No Consent", "dpdp_consent": False},
    )
    assert bad.status_code == 400

    user, token, refresh = register_and_login(client, "priya@paathai.in", "Priya Nair")
    assert user["email_verified"] is False

    ver = client.post("/api/v1/auth/verify-email", headers=auth_headers(token))
    assert ver.status_code == 200
    assert ver.get_json()["data"]["user"]["email_verified"] is True

    ref = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert ref.status_code == 200
    new_token = ref.get_json()["data"]["access_token"]
    assert client.get("/api/v1/users/me", headers=auth_headers(new_token)).status_code == 200


def test_routing_honest_unavailable_and_alternatives(client, monkeypatch):
    _, token, _ = register_and_login(client, "route@paathai.in")

    # 1. Provider outage returns 503 instead of fake routes
    def fail_get(*args, **kwargs):
        import requests
        raise requests.RequestException("Upstream down")

    monkeypatch.setattr("app.routes.providers.requests.get", fail_get)
    down = client.post(
        "/api/v1/routes/alternatives",
        headers=auth_headers(token),
        json={"origin_lat": 12.9716, "origin_lng": 77.5946, "dest_lat": 12.9352, "dest_lng": 77.6245, "modes": ["cycling"]},
    )
    assert down.status_code == 503
    assert down.get_json()["error"]["code"] == "routing_unavailable"

    # 2. Valid OSRM response returns real computed alternatives, eco & safety scoring
    class FakeResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "code": "Ok",
                "routes": [
                    {
                        "distance": 4500,
                        "duration": 900,
                        "geometry": {
                            "coordinates": [
                                [77.5946, 12.9716],
                                [77.6100, 12.9500],
                                [77.6245, 12.9352],
                            ]
                        },
                    }
                ],
            }

    monkeypatch.setattr("app.routes.providers.requests.get", lambda *a, **kw: FakeResp())
    ok = client.post(
        "/api/v1/routes/alternatives",
        headers=auth_headers(token),
        json={"origin_lat": 12.9716, "origin_lng": 77.5946, "dest_lat": 12.9352, "dest_lng": 77.6245, "modes": ["cycling", "car"]},
    )
    assert ok.status_code == 200
    alts = ok.get_json()["data"]["alternatives"]
    assert len(alts) == 2
    cyc = next(a for a in alts if a["transport_mode"] == "cycling")
    assert cyc["distance_km"] == 4.5
    assert cyc["environmental_impact"]["estimated_co2_saved_kg"] == round(4.5 * 0.171, 3)
    assert "does not guarantee" in cyc["safety"]["disclaimer"]


def test_trip_tracking_validation_and_idempotent_points(client):
    user, token, _ = register_and_login(client, "trip@paathai.in")

    start = client.post(
        "/api/v1/trips/start",
        headers=auth_headers(token),
        json={
            "transport_mode": "cycling",
            "origin_name": "MG Road",
            "origin_lat": 12.9756,
            "origin_lng": 77.6066,
            "dest_name": "Indiranagar",
            "dest_lat": 12.9784,
            "dest_lng": 77.6408,
            "planned_distance_km": 3.8,
            "planned_duration_min": 15,
        },
    )
    assert start.status_code == 201
    trip_id = start.get_json()["data"]["id"]

    # Send valid breadcrumbs + 1 low-accuracy drift point + 1 impossible teleport (>5km jump)
    pts = client.post(
        f"/api/v1/trips/{trip_id}/locations",
        headers=auth_headers(token),
        json={
            "locations": [
                {"latitude": 12.9765, "longitude": 77.6150, "accuracy_m": 12},
                {"latitude": 12.9999, "longitude": 77.6999, "accuracy_m": 250},  # drift rejected
                {"latitude": 13.5000, "longitude": 78.2000, "accuracy_m": 10},   # teleport rejected
                {"latitude": 12.9775, "longitude": 77.6280, "accuracy_m": 10},
                {"latitude": 12.9784, "longitude": 77.6408, "accuracy_m": 9},
            ]
        },
    )
    assert pts.status_code == 200
    assert pts.get_json()["data"]["accepted_points"] == 3
    assert pts.get_json()["data"]["skipped_drift"] == 2

    # Simulate 15 minutes elapsed for realistic 3.8 km cycling speed (~15.2 km/h)
    from datetime import datetime, timedelta, timezone
    from app.models import Trip
    with client.application.app_context():
        t = db.session.get(Trip, trip_id)
        t.started_at = datetime.now(timezone.utc) - timedelta(minutes=15)
        db.session.commit()

    comp1 = client.post(f"/api/v1/trips/{trip_id}/complete", headers=auth_headers(token), json={})
    assert comp1.status_code == 200
    c1_data = comp1.get_json()["data"]
    assert c1_data["trip"]["points_awarded"] > 0
    bal_after_first = c1_data["points_balance"]

    # Duplicate completion attempt must NOT award duplicate points
    comp2 = client.post(f"/api/v1/trips/{trip_id}/complete", headers=auth_headers(token), json={})
    assert comp2.status_code == 200
    assert comp2.get_json()["data"]["duplicate_completion"] is True

    me = client.get("/api/v1/users/me", headers=auth_headers(token))
    assert me.get_json()["data"]["profile"]["points_balance"] == bal_after_first

    # Speed-spoofing test: 3.8 km cycling completed in <30s is rejected for Eco Points
    spoof_start = client.post(
        "/api/v1/trips/start",
        headers=auth_headers(token),
        json={
            "transport_mode": "cycling",
            "origin_lat": 12.9756,
            "origin_lng": 77.6066,
            "dest_lat": 12.9784,
            "dest_lng": 77.6408,
        },
    ).get_json()["data"]["id"]
    client.post(
        f"/api/v1/trips/{spoof_start}/locations",
        headers=auth_headers(token),
        json={"locations": [{"latitude": 12.9784, "longitude": 77.6408, "accuracy_m": 10}]},
    )
    spoof_comp = client.post(f"/api/v1/trips/{spoof_start}/complete", headers=auth_headers(token), json={}).get_json()["data"]
    assert spoof_comp["trip"]["points_awarded"] == 0
    assert "plausibility limit" in spoof_comp["trip"]["validation_notes"]


def test_sos_and_trusted_contacts_and_idor(client):
    _, token_a, _ = register_and_login(client, "alice@paathai.in", "Alice")
    _, token_b, _ = register_and_login(client, "bob@paathai.in", "Bob")

    c_res = client.post(
        "/api/v1/safety/contacts",
        headers=auth_headers(token_a),
        json={"name": "Meera", "phone_number": "+919876543210", "relationship": "Sister", "is_primary": True},
    )
    assert c_res.status_code == 201
    contact_id = c_res.get_json()["data"]["id"]

    # IDOR check: Bob cannot delete Alice's contact
    assert client.delete(f"/api/v1/safety/contacts/{contact_id}", headers=auth_headers(token_b)).status_code == 404

    sos_res = client.post(
        "/api/v1/sos",
        headers=auth_headers(token_a),
        json={"latitude": 12.9716, "longitude": 77.5946, "notes": "Need assistance"},
    )
    assert sos_res.status_code == 201
    sos_data = sos_res.get_json()["data"]
    assert sos_data["status"] == "notification_pending"
    assert sos_data["notifications"][0]["delivery_status"] == "not_configured"
    assert "NOT automatically contacted" in sos_data["emergency_services_notice"]

    # Bob cannot read or cancel Alice's SOS incident
    assert client.get(f"/api/v1/sos/{sos_data['id']}", headers=auth_headers(token_b)).status_code == 404
    assert client.post(f"/api/v1/sos/{sos_data['id']}/cancel", headers=auth_headers(token_b)).status_code == 404

    cancel = client.post(f"/api/v1/sos/{sos_data['id']}/cancel", headers=auth_headers(token_a))
    assert cancel.status_code == 200
    assert cancel.get_json()["data"]["status"] == "cancelled"


def test_hazard_reporting_voting_admin_moderation_and_rewards(client):
    u1, t1, _ = register_and_login(client, "reporter@paathai.in", "Reporter One")
    u2, t2, _ = register_and_login(client, "voter@paathai.in", "Voter Two")
    u3, t3, _ = register_and_login(client, "admin@paathai.in", "Admin User")

    # Grant admin role directly in DB fixture
    with client.application.app_context():
        db.session.add(AdminRole(user_id=u3["id"], role="admin"))
        db.session.commit()

    # Invalid file upload rejected
    bad_img = client.post(
        "/api/v1/reports",
        headers=auth_headers(t1),
        data={
            "category": "pothole",
            "severity": "high",
            "description": "Large pothole near junction",
            "latitude": "12.9716",
            "longitude": "77.5946",
            "image": (io.BytesIO(b"not-an-exe"), "malware.exe", "application/x-msdownload"),
        },
        content_type="multipart/form-data",
    )
    assert bad_img.status_code == 422

    # Valid report submission
    rep = client.post(
        "/api/v1/reports",
        headers=auth_headers(t1),
        json={
            "category": "poor_lighting",
            "severity": "high",
            "description": "Streetlights out on 4th cross road",
            "latitude": 12.9716,
            "longitude": 77.5946,
        },
    )
    assert rep.status_code == 201
    report_id = rep.get_json()["data"]["id"]
    assert rep.get_json()["data"]["is_verified"] is False

    # Reporter cannot self-vote
    assert client.post(f"/api/v1/reports/{report_id}/vote", headers=auth_headers(t1), json={"vote_type": "confirm"}).status_code == 403

    # Voter confirms
    v = client.post(f"/api/v1/reports/{report_id}/vote", headers=auth_headers(t2), json={"vote_type": "confirm"})
    assert v.status_code == 200
    assert v.get_json()["data"]["confirmations_count"] == 1

    # Non-admin blocked from admin moderation
    assert client.post(
        f"/api/v1/admin/reports/{report_id}/moderate",
        headers=auth_headers(t1),
        json={"decision": "verified", "reason": "Self approve attempt"},
    ).status_code == 403

    # Admin verifies report -> reporter gets 25 points
    mod = client.post(
        f"/api/v1/admin/reports/{report_id}/moderate",
        headers=auth_headers(t3),
        json={"decision": "verified", "reason": "Confirmed via street audit"},
    )
    assert mod.status_code == 200
    assert mod.get_json()["data"]["verification_status"] == "verified"

    # Top up reporter points via admin adjustment to test atomic reward redemption
    adj = client.post(
        f"/api/v1/admin/users/{u1['id']}/points",
        headers=auth_headers(t3),
        json={"points": 200, "reason": "Beta tester bonus"},
    )
    assert adj.status_code == 200
    assert adj.get_json()["data"]["points_balance"] == 225

    rewards = client.get("/api/v1/rewards", headers=auth_headers(t1)).get_json()["data"]
    cycle_reward = next(r for r in rewards if r["points_cost"] == 150)

    # First redemption succeeds (225 -> 75)
    red1 = client.post(
        "/api/v1/rewards/redeem",
        headers=auth_headers(t1),
        json={"reward_id": cycle_reward["id"], "idempotency_key": "idem-key-0001"},
    )
    assert red1.status_code == 201
    assert red1.get_json()["data"]["points_balance"] == 75

    # Replay with same idempotency_key returns existing without double-charge
    red_replay = client.post(
        "/api/v1/rewards/redeem",
        headers=auth_headers(t1),
        json={"reward_id": cycle_reward["id"], "idempotency_key": "idem-key-0001"},
    )
    assert red_replay.status_code == 200

    # Second distinct redemption fails with insufficient points (75 < 150)
    red2 = client.post(
        "/api/v1/rewards/redeem",
        headers=auth_headers(t1),
        json={"reward_id": cycle_reward["id"], "idempotency_key": "idem-key-0002"},
    )
    assert red2.status_code == 400
    assert red2.get_json()["error"]["code"] == "insufficient_points"

    # Opt-in leaderboard privacy check
    lb_before = client.get("/api/v1/leaderboard", headers=auth_headers(t1)).get_json()["data"]["entries"]
    assert all(e["user_id"] != u1["id"] for e in lb_before)

    client.put("/api/v1/users/privacy", headers=auth_headers(t1), json={"leaderboard_opt_in": True})
    lb_after = client.get("/api/v1/leaderboard", headers=auth_headers(t1)).get_json()["data"]["entries"]
    assert any(e["user_id"] == u1["id"] for e in lb_after)

    # Audit logs recorded
    logs = client.get("/api/v1/admin/audit-logs", headers=auth_headers(t3)).get_json()["data"]
    assert len(logs) >= 2
