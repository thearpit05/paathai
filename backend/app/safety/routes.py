import secrets
from datetime import datetime, timedelta, timezone
from flask import Blueprint, g, request
from pydantic import BaseModel, EmailStr, Field, ValidationError
from app.common.geo import haversine_km
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import (
    JourneyAlert,
    JourneyGuardianSetting,
    JourneyShare,
    Notification,
    Trip,
    TripLocation,
    TrustedContact,
)

safety_bp = Blueprint("safety", __name__, url_prefix="/api/v1/safety")


class ContactSchema(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone_number: str = Field(min_length=7, max_length=30)
    email: EmailStr | None = None
    relationship: str = Field(min_length=2, max_length=50)
    is_primary: bool = False
    notify_on_sos: bool = True
    notify_on_journey_start: bool = False


class ShareJourneySchema(BaseModel):
    trip_id: str = Field(min_length=10, max_length=60)
    expires_hours: int = Field(default=6, ge=1, le=24)


def _serialize_contact(c: TrustedContact) -> dict:
    return {
        "id": c.id,
        "name": c.name,
        "phone_number": c.phone_number,
        "email": c.email,
        "relationship": c.relationship,
        "is_primary": c.is_primary,
        "notify_on_sos": c.notify_on_sos,
        "notify_on_journey_start": c.notify_on_journey_start,
        "verification_status": c.verification_status,
        "created_at": c.created_at.isoformat(),
    }


@safety_bp.get("/contacts")
@require_auth
def list_contacts():
    rows = (
        TrustedContact.query.filter_by(user_id=g.user_id)
        .order_by(TrustedContact.is_primary.desc(), TrustedContact.created_at.asc())
        .all()
    )
    return api_response([_serialize_contact(c) for c in rows])


@safety_bp.post("/contacts")
@require_auth
def create_contact():
    try:
        body = ContactSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid trusted contact details", 422, "validation_error", exc.errors())

    if TrustedContact.query.filter_by(user_id=g.user_id).count() >= 5:
        return api_error("Maximum of 5 trusted contacts allowed", 400, "contact_limit_reached")

    if body.is_primary:
        TrustedContact.query.filter_by(user_id=g.user_id, is_primary=True).update({"is_primary": False})

    contact = TrustedContact(user_id=g.user_id, **body.model_dump())
    db.session.add(contact)
    db.session.commit()
    return api_response(_serialize_contact(contact), message="Trusted contact added", status_code=201)


@safety_bp.patch("/contacts/<contact_id>")
@require_auth
def update_contact(contact_id: str):
    contact = TrustedContact.query.filter_by(id=contact_id, user_id=g.user_id).first()
    if not contact:
        return api_error("Trusted contact not found", 404, "not_found")
    try:
        body = ContactSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid contact update", 422, "validation_error", exc.errors())

    if body.is_primary:
        TrustedContact.query.filter_by(user_id=g.user_id, is_primary=True).update({"is_primary": False})

    for field, val in body.model_dump().items():
        setattr(contact, field, val)
    db.session.commit()
    return api_response(_serialize_contact(contact), message="Trusted contact updated")


@safety_bp.delete("/contacts/<contact_id>")
@require_auth
def delete_contact(contact_id: str):
    contact = TrustedContact.query.filter_by(id=contact_id, user_id=g.user_id).first()
    if not contact:
        return api_error("Trusted contact not found", 404, "not_found")
    db.session.delete(contact)
    db.session.commit()
    return api_response({"deleted": True}, message="Trusted contact removed")


@safety_bp.post("/journeys")
@require_auth
def start_journey_share():
    try:
        body = ShareJourneySchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid journey share payload", 422, "validation_error", exc.errors())

    trip = Trip.query.filter_by(id=body.trip_id, user_id=g.user_id).first()
    if not trip or trip.status not in ("active", "paused"):
        return api_error("Active trip required to share journey", 404, "trip_not_active")

    existing = JourneyShare.query.filter_by(trip_id=trip.id, is_active=True).first()
    if existing:
        return api_response(
            {
                "id": existing.id,
                "share_token": existing.share_token,
                "expires_at": existing.expires_at.isoformat(),
                "is_active": existing.is_active,
            },
            message="Active journey share returned",
        )

    share = JourneyShare(
        trip_id=trip.id,
        user_id=g.user_id,
        share_token=secrets.token_urlsafe(24),
        is_active=True,
        expires_at=datetime.now(timezone.utc) + timedelta(hours=body.expires_hours),
    )
    db.session.add(share)
    db.session.commit()
    return api_response(
        {
            "id": share.id,
            "share_token": share.share_token,
            "expires_at": share.expires_at.isoformat(),
            "is_active": share.is_active,
        },
        message="Journey live share link created",
        status_code=201,
    )


@safety_bp.get("/journeys/<share_token>")
def view_shared_journey(share_token: str):
    """Authorized token-scoped view for trusted contacts without exposing full account profile."""
    share = JourneyShare.query.filter_by(share_token=share_token, is_active=True).first()
    if not share:
        return api_error("Shared journey link is invalid or inactive", 404, "not_found")
    exp = share.expires_at if share.expires_at.tzinfo else share.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        return api_error("Shared journey link has expired", 410, "share_expired")

    trip = db.session.get(Trip, share.trip_id)
    latest_loc = (
        TripLocation.query.filter_by(trip_id=share.trip_id)
        .order_by(TripLocation.recorded_at.desc())
        .first()
    )
    alerts = JourneyAlert.query.filter_by(trip_id=share.trip_id).order_by(JourneyAlert.created_at.desc()).all()
    return api_response(
        {
            "trip_status": trip.status if trip else "unknown",
            "transport_mode": trip.transport_mode if trip else None,
            "latest_location": {
                "latitude": latest_loc.latitude,
                "longitude": latest_loc.longitude,
                "recorded_at": latest_loc.recorded_at.isoformat(),
            }
            if latest_loc
            else None,
            "alerts": [{"type": a.alert_type, "severity": a.severity, "message": a.message} for a in alerts],
            "expires_at": exp.isoformat(),
        }
    )


@safety_bp.post("/journeys/<share_id>/stop")
@require_auth
def stop_journey_share(share_id: str):
    share = JourneyShare.query.filter_by(id=share_id, user_id=g.user_id).first()
    if not share:
        return api_error("Journey share not found", 404, "not_found")
    share.is_active = False
    db.session.commit()
    return api_response({"is_active": False}, message="Journey sharing stopped")


class GuardianSettingsSchema(BaseModel):
    enabled: bool | None = None
    monitor_route_deviation: bool | None = None
    monitor_long_stops: bool | None = None
    monitor_arrival_delay: bool | None = None
    stop_threshold_minutes: int | None = Field(default=None, ge=3, le=60)
    delay_threshold_minutes: int | None = Field(default=None, ge=5, le=120)
    require_check_in_before_escalation: bool | None = None
    escalate_to_trusted_contacts: bool | None = None


class GuardianEvaluateSchema(BaseModel):
    trip_id: str = Field(min_length=10, max_length=60)
    current_lat: float | None = None
    current_lng: float | None = None


class GuardianCheckInSchema(BaseModel):
    alert_id: str = Field(min_length=10, max_length=60)
    response: str = Field(pattern="^(safe|escalate)$")


def _get_or_create_guardian_settings(user_id: str) -> JourneyGuardianSetting:
    row = db.session.get(JourneyGuardianSetting, user_id)
    if not row:
        row = JourneyGuardianSetting(user_id=user_id)
        db.session.add(row)
        db.session.flush()
    return row


def _serialize_guardian_settings(s: JourneyGuardianSetting) -> dict:
    return {
        "enabled": s.enabled,
        "monitor_route_deviation": s.monitor_route_deviation,
        "monitor_long_stops": s.monitor_long_stops,
        "monitor_arrival_delay": s.monitor_arrival_delay,
        "stop_threshold_minutes": s.stop_threshold_minutes,
        "delay_threshold_minutes": s.delay_threshold_minutes,
        "require_check_in_before_escalation": s.require_check_in_before_escalation,
        "escalate_to_trusted_contacts": s.escalate_to_trusted_contacts,
    }


@safety_bp.get("/guardian/settings")
@require_auth
def get_guardian_settings():
    s = _get_or_create_guardian_settings(g.user_id)
    db.session.commit()
    return api_response(_serialize_guardian_settings(s))


@safety_bp.put("/guardian/settings")
@require_auth
def update_guardian_settings():
    try:
        body = GuardianSettingsSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid Journey Guardian settings", 422, "validation_error", exc.errors())
    s = _get_or_create_guardian_settings(g.user_id)
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(s, k, v)
    db.session.commit()
    return api_response(_serialize_guardian_settings(s), message="Journey Guardian settings saved")


@safety_bp.post("/guardian/evaluate")
@require_auth
def evaluate_journey_guardian():
    try:
        body = GuardianEvaluateSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid guardian evaluation payload", 422, "validation_error", exc.errors())

    trip = Trip.query.filter_by(id=body.trip_id, user_id=g.user_id).first()
    if not trip or trip.status not in ("active", "paused"):
        return api_error("Active trip not found", 404, "not_found")

    settings = _get_or_create_guardian_settings(g.user_id)
    now = datetime.now(timezone.utc)
    started = trip.started_at if trip.started_at.tzinfo else trip.started_at.replace(tzinfo=timezone.utc)
    elapsed_min = (now - started).total_seconds() / 60.0
    planned_min = trip.planned_duration_min or 20.0
    eta_at = started + timedelta(minutes=planned_min)

    if not settings.enabled:
        db.session.commit()
        return api_response(
            {"guardian_enabled": False, "eta_iso": eta_at.isoformat(), "alerts": []},
            message="Journey Guardian is paused by user settings",
        )

    locs = (
        TripLocation.query.filter_by(trip_id=trip.id)
        .order_by(TripLocation.recorded_at.asc())
        .all()
    )
    latest_lat = body.current_lat if body.current_lat is not None else (locs[-1].latitude if locs else trip.origin_lat)
    latest_lng = body.current_lng if body.current_lng is not None else (locs[-1].longitude if locs else trip.origin_lng)

    def create_deduped_alert(alert_type: str, severity: str, message: str):
        dkey = f"{trip.id}:{alert_type}"
        existing = JourneyAlert.query.filter_by(trip_id=trip.id, dedupe_key=dkey).first()
        if existing:
            return
        alert = JourneyAlert(
            trip_id=trip.id,
            user_id=g.user_id,
            alert_type=alert_type,
            severity=severity,
            message=message,
            requires_check_in=True,
            dedupe_key=dkey,
        )
        db.session.add(alert)
        db.session.add(
            Notification(
                user_id=g.user_id,
                category="safety",
                title="Journey Guardian Check-In",
                body=message,
            )
        )

    # 1. Route deviation check (never immediately triggers SOS)
    if settings.monitor_route_deviation:
        direct_od = haversine_km(trip.origin_lat, trip.origin_lng, trip.dest_lat, trip.dest_lng)
        dist_to_dest = haversine_km(latest_lat, latest_lng, trip.dest_lat, trip.dest_lng)
        if dist_to_dest > max(direct_od * 2.0, direct_od + 5.0):
            create_deduped_alert(
                "route_deviation",
                "medium",
                "You appear off your planned corridor. Please confirm you are safe.",
            )

    # 2. Long stop check: if >=2 GPS samples span >= threshold and displacement < 40m
    if settings.monitor_long_stops and len(locs) >= 2:
        last_pt = locs[-1]
        last_ts = last_pt.recorded_at if last_pt.recorded_at.tzinfo else last_pt.recorded_at.replace(tzinfo=timezone.utc)
        cutoff_ts = last_ts - timedelta(minutes=settings.stop_threshold_minutes)
        window_pts = [
            p for p in locs
            if (p.recorded_at if p.recorded_at.tzinfo else p.recorded_at.replace(tzinfo=timezone.utc)) >= cutoff_ts
        ]
        oldest_pt = locs[0]
        oldest_ts = oldest_pt.recorded_at if oldest_pt.recorded_at.tzinfo else oldest_pt.recorded_at.replace(tzinfo=timezone.utc)
        if (last_ts - oldest_ts).total_seconds() / 60.0 >= settings.stop_threshold_minutes and window_pts:
            anchor = window_pts[0]
            max_move = max(haversine_km(anchor.latitude, anchor.longitude, p.latitude, p.longitude) for p in window_pts)
            if max_move < 0.04:
                create_deduped_alert(
                    "unexpected_stop",
                    "medium",
                    f"Minimal movement detected for ~{settings.stop_threshold_minutes} min. Are you okay?",
                )

    # 3. Arrival delay check
    if settings.monitor_arrival_delay and elapsed_min > (planned_min + settings.delay_threshold_minutes):
        create_deduped_alert(
            "arrival_delay",
            "low",
            "Your trip is running later than estimated arrival time. Confirm safety or update contacts.",
        )

    db.session.commit()
    alerts = JourneyAlert.query.filter_by(trip_id=trip.id).order_by(JourneyAlert.created_at.desc()).all()
    return api_response(
        {
            "guardian_enabled": True,
            "eta_iso": eta_at.isoformat(),
            "elapsed_minutes": round(elapsed_min, 1),
            "alerts": [
                {
                    "id": a.id,
                    "alert_type": a.alert_type,
                    "severity": a.severity,
                    "message": a.message,
                    "acknowledged": a.acknowledged,
                    "requires_check_in": a.requires_check_in,
                    "confirmed_safe": a.user_confirmed_safe_at is not None,
                    "escalated": a.escalated_at is not None,
                    "created_at": a.created_at.isoformat(),
                }
                for a in alerts
            ],
        }
    )


@safety_bp.post("/guardian/check-in")
@require_auth
def guardian_check_in():
    try:
        body = GuardianCheckInSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid check-in payload", 422, "validation_error", exc.errors())

    alert = JourneyAlert.query.filter_by(id=body.alert_id, user_id=g.user_id).first()
    if not alert:
        return api_error("Journey alert not found", 404, "not_found")

    now = datetime.now(timezone.utc)
    alert.acknowledged = True
    alert.requires_check_in = False

    if body.response == "safe":
        alert.user_confirmed_safe_at = now
        db.session.commit()
        return api_response(
            {"alert_id": alert.id, "status": "confirmed_safe"},
            message="Safe check-in recorded.",
        )

    # Escalation requested explicitly by user
    alert.escalated_at = now
    contacts = TrustedContact.query.filter_by(user_id=g.user_id, notify_on_sos=True).all()
    db.session.add(
        Notification(
            user_id=g.user_id,
            category="safety",
            title="Guardian Escalation Logged",
            body="Escalation recorded. Open SOS to send coordinates or dial 112 directly.",
        )
    )
    db.session.commit()
    return api_response(
        {
            "alert_id": alert.id,
            "status": "escalated",
            "trusted_contacts_count": len(contacts),
            "delivery_status": "not_configured" if contacts else "no_contacts",
            "notice": "External SMS gateway is not configured; use the SOS screen for direct SMS/112 dispatch.",
        },
        message="Guardian escalation recorded.",
    )
