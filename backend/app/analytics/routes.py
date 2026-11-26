from collections import defaultdict
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g
from app.common.responses import api_response
from app.middleware.auth import require_auth
from app.models import HazardReport, Trip

analytics_bp = Blueprint("analytics", __name__, url_prefix="/api/v1/analytics")


def _aggregate_trips(trips: list[Trip]) -> dict:
    total_distance = round(sum(t.actual_distance_km for t in trips), 2)
    total_co2_saved = round(sum(t.estimated_co2_saved_kg for t in trips), 3)
    total_co2_emitted = round(sum(t.estimated_co2_kg for t in trips), 3)
    total_points = sum(t.points_awarded for t in trips)

    mode_breakdown = defaultdict(lambda: {"trips": 0, "distance_km": 0.0, "co2_saved_kg": 0.0})
    for t in trips:
        bucket = mode_breakdown[t.transport_mode]
        bucket["trips"] += 1
        bucket["distance_km"] = round(bucket["distance_km"] + t.actual_distance_km, 2)
        bucket["co2_saved_kg"] = round(bucket["co2_saved_kg"] + t.estimated_co2_saved_kg, 3)

    return {
        "completed_trips": len(trips),
        "total_distance_km": total_distance,
        "estimated_co2_saved_kg": total_co2_saved,
        "estimated_co2_emitted_kg": total_co2_emitted,
        "points_earned_from_trips": total_points,
        "mode_breakdown": dict(mode_breakdown),
    }


@analytics_bp.get("/overview")
@require_auth
def overview():
    completed = Trip.query.filter_by(user_id=g.user_id, status="completed").all()
    reports_submitted = HazardReport.query.filter_by(reporter_id=g.user_id).count()
    reports_verified = HazardReport.query.filter_by(
        reporter_id=g.user_id, verification_status="verified"
    ).count()

    data = _aggregate_trips(completed)
    data["eco_points_balance"] = g.current_user.points_balance
    data["reports_submitted"] = reports_submitted
    data["reports_verified"] = reports_verified
    data["methodology_note"] = "CO2 savings are server-calculated estimates against an average single-occupancy passenger car baseline (0.171 kg CO2e/pkm)."
    return api_response(data)


@analytics_bp.get("/weekly")
@require_auth
def weekly():
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    trips = Trip.query.filter(
        Trip.user_id == g.user_id,
        Trip.status == "completed",
        Trip.completed_at >= cutoff,
    ).all()
    return api_response({"period": "7d", **_aggregate_trips(trips)})


@analytics_bp.get("/monthly")
@require_auth
def monthly():
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    trips = Trip.query.filter(
        Trip.user_id == g.user_id,
        Trip.status == "completed",
        Trip.completed_at >= cutoff,
    ).all()
    return api_response({"period": "30d", **_aggregate_trips(trips)})
