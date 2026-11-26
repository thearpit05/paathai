from datetime import datetime, timezone
from flask import Blueprint, g, request
from pydantic import BaseModel, Field, ValidationError
from app.common.geo import compute_polyline_distance_km, haversine_km, is_valid_coordinate
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import (
    EnvironmentalMetric,
    JourneyAlert,
    Notification,
    Trip,
    TripEvent,
    TripLocation,
)
from app.routes.eco_engine import calculate_environmental_impact
from app.rewards.service import award_points_idempotent, evaluate_user_badges

trips_bp = Blueprint("trips", __name__, url_prefix="/api/v1/trips")

VALID_MODES = {"walking", "cycling", "public_transit", "two_wheeler", "car"}
MODE_MAX_SPEED_KMH = {
    "walking": 18.0,
    "cycling": 48.0,
    "public_transit": 110.0,
    "two_wheeler": 120.0,
    "car": 140.0,
}
POINTS_PER_KM = {
    "walking": 15,
    "cycling": 12,
    "public_transit": 8,
    "two_wheeler": 3,
    "car": 0,
}


class StartTripSchema(BaseModel):
    transport_mode: str
    origin_name: str | None = Field(default=None, max_length=200)
    origin_lat: float
    origin_lng: float
    dest_name: str | None = Field(default=None, max_length=200)
    dest_lat: float
    dest_lng: float
    planned_distance_km: float = Field(ge=0, le=500, default=0)
    planned_duration_min: float = Field(ge=0, le=1440, default=0)
    safety_score_snapshot: float | None = Field(default=None, ge=0, le=100)


class LocationPointSchema(BaseModel):
    latitude: float
    longitude: float
    accuracy_m: float | None = Field(default=None, ge=0)
    speed_mps: float | None = Field(default=None, ge=0)
    recorded_at: datetime | None = None


class BatchLocationsSchema(BaseModel):
    locations: list[LocationPointSchema] = Field(min_length=1, max_length=100)


class CompleteTripSchema(BaseModel):
    end_lat: float | None = None
    end_lng: float | None = None
    notes: str | None = Field(default=None, max_length=300)


def _serialize_trip(t: Trip) -> dict:
    return {
        "id": t.id,
        "transport_mode": t.transport_mode,
        "status": t.status,
        "origin_name": t.origin_name,
        "origin_lat": t.origin_lat,
        "origin_lng": t.origin_lng,
        "dest_name": t.dest_name,
        "dest_lat": t.dest_lat,
        "dest_lng": t.dest_lng,
        "planned_distance_km": t.planned_distance_km,
        "actual_distance_km": t.actual_distance_km,
        "planned_duration_min": t.planned_duration_min,
        "actual_duration_min": t.actual_duration_min,
        "safety_score_snapshot": t.safety_score_snapshot,
        "estimated_co2_kg": t.estimated_co2_kg,
        "estimated_co2_saved_kg": t.estimated_co2_saved_kg,
        "points_awarded": t.points_awarded,
        "validation_notes": t.validation_notes,
        "started_at": t.started_at.isoformat(),
        "completed_at": t.completed_at.isoformat() if t.completed_at else None,
    }


@trips_bp.get("")
@require_auth
def list_trips():
    page = max(1, int(request.args.get("page", 1)))
    per_page = min(50, max(1, int(request.args.get("per_page", 20))))
    q = Trip.query.filter_by(user_id=g.user_id).order_by(Trip.started_at.desc())
    total = q.count()
    items = q.offset((page - 1) * per_page).limit(per_page).all()
    return api_response(
        [_serialize_trip(t) for t in items],
        meta={"page": page, "per_page": per_page, "total": total},
    )


@trips_bp.post("/start")
@require_auth
def start_trip():
    try:
        body = StartTripSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid trip start parameters", 422, "validation_error", exc.errors())

    if body.transport_mode not in VALID_MODES:
        return api_error("Unsupported transport mode", 422, "invalid_mode")
    if not (is_valid_coordinate(body.origin_lat, body.origin_lng) and is_valid_coordinate(body.dest_lat, body.dest_lng)):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    trip = Trip(
        user_id=g.user_id,
        transport_mode=body.transport_mode,
        status="active",
        origin_name=body.origin_name,
        origin_lat=body.origin_lat,
        origin_lng=body.origin_lng,
        dest_name=body.dest_name,
        dest_lat=body.dest_lat,
        dest_lng=body.dest_lng,
        planned_distance_km=body.planned_distance_km,
        planned_duration_min=body.planned_duration_min,
        safety_score_snapshot=body.safety_score_snapshot,
    )
    db.session.add(trip)
    db.session.flush()
    db.session.add(
        TripLocation(
            trip_id=trip.id,
            latitude=body.origin_lat,
            longitude=body.origin_lng,
        )
    )
    db.session.add(TripEvent(trip_id=trip.id, event_type="started", payload={"mode": body.transport_mode}))
    db.session.commit()
    return api_response(_serialize_trip(trip), message="Trip started", status_code=201)


@trips_bp.get("/<trip_id>")
@require_auth
def get_trip(trip_id: str):
    trip = Trip.query.filter_by(id=trip_id, user_id=g.user_id).first()
    if not trip:
        return api_error("Trip not found", 404, "not_found")
    locs = TripLocation.query.filter_by(trip_id=trip.id).order_by(TripLocation.recorded_at.asc()).all()
    data = _serialize_trip(trip)
    data["breadcrumbs"] = [
        {
            "latitude": l.latitude,
            "longitude": l.longitude,
            "accuracy_m": l.accuracy_m,
            "recorded_at": l.recorded_at.isoformat(),
        }
        for l in locs
    ]
    return api_response(data)


@trips_bp.post("/<trip_id>/locations")
@require_auth
def ingest_locations(trip_id: str):
    trip = Trip.query.filter_by(id=trip_id, user_id=g.user_id).first()
    if not trip:
        return api_error("Trip not found", 404, "not_found")
    if trip.status not in ("active", "paused"):
        return api_error("Cannot log locations for a closed trip", 400, "trip_closed")

    try:
        body = BatchLocationsSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid GPS location batch", 422, "validation_error", exc.errors())

    last_loc = (
        TripLocation.query.filter_by(trip_id=trip.id)
        .order_by(TripLocation.recorded_at.desc())
        .first()
    )
    accepted = 0
    skipped_drift = 0
    alerts_created = []

    for pt in body.locations:
        if not is_valid_coordinate(pt.latitude, pt.longitude):
            continue
        # Reject poor GPS accuracy > 120m to prevent drift inflation
        if pt.accuracy_m is not None and pt.accuracy_m > 120.0:
            skipped_drift += 1
            continue
        if last_loc is not None:
            dist_km = haversine_km(last_loc.latitude, last_loc.longitude, pt.latitude, pt.longitude)
            # Filter duplicate points < 5m
            if dist_km < 0.005:
                continue
            # Filter impossible GPS teleports (> 5 km in one sample step)
            if dist_km > 5.0:
                skipped_drift += 1
                continue

        rec = TripLocation(
            trip_id=trip.id,
            latitude=pt.latitude,
            longitude=pt.longitude,
            accuracy_m=pt.accuracy_m,
            speed_mps=pt.speed_mps,
            recorded_at=pt.recorded_at or datetime.now(timezone.utc),
        )
        db.session.add(rec)
        last_loc = rec
        accepted += 1

    # Recompute server-side tracked distance from filtered breadcrumbs
    all_pts = [
        (r.latitude, r.longitude)
        for r in TripLocation.query.filter_by(trip_id=trip.id).order_by(TripLocation.recorded_at.asc()).all()
    ]
    # Include newly added uncommitted rows already flushed
    db.session.flush()
    all_pts = [
        (r.latitude, r.longitude)
        for r in TripLocation.query.filter_by(trip_id=trip.id).order_by(TripLocation.recorded_at.asc()).all()
    ]
    trip.actual_distance_km = round(compute_polyline_distance_km(all_pts), 2)

    # Deviation check if latest point moves significantly farther from destination than origin
    if last_loc and trip.planned_distance_km > 0:
        direct_od = haversine_km(trip.origin_lat, trip.origin_lng, trip.dest_lat, trip.dest_lng)
        dist_to_dest = haversine_km(last_loc.latitude, last_loc.longitude, trip.dest_lat, trip.dest_lng)
        if dist_to_dest > max(direct_od * 2.0, direct_od + 5.0):
            existing_alert = JourneyAlert.query.filter_by(
                trip_id=trip.id, alert_type="route_deviation"
            ).first()
            if not existing_alert:
                alert = JourneyAlert(
                    trip_id=trip.id,
                    user_id=g.user_id,
                    alert_type="route_deviation",
                    severity="medium",
                    message="Tracked position appears significantly off the planned corridor.",
                )
                db.session.add(alert)
                alerts_created.append(alert.message)

    db.session.commit()
    return api_response(
        {
            "accepted_points": accepted,
            "skipped_drift": skipped_drift,
            "actual_distance_km": trip.actual_distance_km,
            "alerts": alerts_created,
        },
        message="Locations processed",
    )


@trips_bp.post("/<trip_id>/pause")
@require_auth
def pause_trip(trip_id: str):
    trip = Trip.query.filter_by(id=trip_id, user_id=g.user_id).first()
    if not trip or trip.status != "active":
        return api_error("Active trip not found", 404, "not_found")
    trip.status = "paused"
    db.session.add(TripEvent(trip_id=trip.id, event_type="paused", payload={}))
    db.session.commit()
    return api_response(_serialize_trip(trip), message="Trip paused")


@trips_bp.post("/<trip_id>/resume")
@require_auth
def resume_trip(trip_id: str):
    trip = Trip.query.filter_by(id=trip_id, user_id=g.user_id).first()
    if not trip or trip.status != "paused":
        return api_error("Paused trip not found", 404, "not_found")
    trip.status = "active"
    db.session.add(TripEvent(trip_id=trip.id, event_type="resumed", payload={}))
    db.session.commit()
    return api_response(_serialize_trip(trip), message="Trip resumed")


@trips_bp.post("/<trip_id>/complete")
@require_auth
def complete_trip(trip_id: str):
    """
    Validates trip completion server-side, computes environmental impact via documented
    emission factors, and atomically credits Eco Points idempotently.
    Never trusts client-supplied distance or points.
    """
    trip = Trip.query.filter_by(id=trip_id, user_id=g.user_id).first()
    if not trip:
        return api_error("Trip not found", 404, "not_found")

    # Idempotent guard: already completed trips return existing summary without re-awarding points
    if trip.status == "completed":
        return api_response(
            {"trip": _serialize_trip(trip), "duplicate_completion": True, "new_badges": []},
            message="Trip already completed",
        )
    if trip.status not in ("active", "paused"):
        return api_error("Trip cannot be completed from current state", 400, "invalid_state")

    body_json = request.get_json(silent=True) or {}
    try:
        body = CompleteTripSchema.model_validate(body_json)
    except ValidationError as exc:
        return api_error("Invalid completion payload", 422, "validation_error", exc.errors())

    if body.end_lat is not None and body.end_lng is not None and is_valid_coordinate(body.end_lat, body.end_lng):
        last_loc = (
            TripLocation.query.filter_by(trip_id=trip.id)
            .order_by(TripLocation.recorded_at.desc())
            .first()
        )
        if not last_loc or haversine_km(last_loc.latitude, last_loc.longitude, body.end_lat, body.end_lng) <= 5.0:
            db.session.add(TripLocation(trip_id=trip.id, latitude=body.end_lat, longitude=body.end_lng))
            db.session.flush()

    now = datetime.now(timezone.utc)
    started = trip.started_at if trip.started_at.tzinfo else trip.started_at.replace(tzinfo=timezone.utc)
    duration_min = max(0.5, round((now - started).total_seconds() / 60.0, 2))

    pts = [
        (r.latitude, r.longitude)
        for r in TripLocation.query.filter_by(trip_id=trip.id).order_by(TripLocation.recorded_at.asc()).all()
    ]
    tracked_km = round(compute_polyline_distance_km(pts), 2)

    # Anti-fraud speed plausibility validation
    avg_speed_kmh = (tracked_km / (duration_min / 60.0)) if duration_min > 0 else 0.0
    max_allowed = MODE_MAX_SPEED_KMH.get(trip.transport_mode, 100.0)
    validation_notes = []
    eligible_for_points = True

    if tracked_km < 0.15:
        eligible_for_points = False
        validation_notes.append("Distance under 0.15 km minimum threshold for Eco Points.")
    elif avg_speed_kmh > max_allowed:
        eligible_for_points = False
        validation_notes.append(
            f"Average speed ({avg_speed_kmh:.1f} km/h) exceeded plausibility limit for {trip.transport_mode}."
        )
    else:
        validation_notes.append("GPS trajectory verified server-side.")

    eco = calculate_environmental_impact(trip.transport_mode, tracked_km)
    raw_points = int(round(tracked_km * POINTS_PER_KM.get(trip.transport_mode, 0)))
    awarded_points = min(500, raw_points) if eligible_for_points else 0

    trip.status = "completed"
    trip.completed_at = now
    trip.actual_distance_km = tracked_km
    trip.actual_duration_min = duration_min
    trip.estimated_co2_kg = eco["estimated_co2_kg"]
    trip.estimated_co2_saved_kg = eco["estimated_co2_saved_kg"]
    trip.points_awarded = awarded_points
    trip.validation_notes = " ".join(validation_notes)

    if not EnvironmentalMetric.query.filter_by(trip_id=trip.id).first():
        db.session.add(
            EnvironmentalMetric(
                trip_id=trip.id,
                user_id=g.user_id,
                emission_factor_id=eco["emission_factor_id"],
                distance_km=tracked_km,
                estimated_co2_kg=eco["estimated_co2_kg"],
                baseline_co2_kg=eco["baseline_car_co2_kg"],
                estimated_co2_saved_kg=eco["estimated_co2_saved_kg"],
            )
        )

    if awarded_points > 0:
        award_points_idempotent(
            user_id=g.user_id,
            transaction_type="trip_reward",
            points=awarded_points,
            reference_type="trip",
            reference_id=trip.id,
            description=f"Completed {tracked_km:.2f} km {trip.transport_mode.replace('_', ' ')} trip",
        )
        db.session.add(
            Notification(
                user_id=g.user_id,
                category="trip",
                title="Eco Points Credited",
                body=f"You earned {awarded_points} Eco Points and saved ~{eco['estimated_co2_saved_kg']} kg CO2.",
            )
        )

    db.session.add(
        TripEvent(
            trip_id=trip.id,
            event_type="completed",
            payload={"distance_km": tracked_km, "points": awarded_points},
        )
    )
    new_badges = evaluate_user_badges(g.user_id)
    db.session.commit()

    return api_response(
        {
            "trip": _serialize_trip(trip),
            "environmental_impact": eco,
            "new_badges": new_badges,
            "points_balance": g.current_user.points_balance,
            "duplicate_completion": False,
        },
        message="Trip completed and validated",
    )
