from datetime import datetime, timezone
from flask import Blueprint, g, request
from pydantic import BaseModel, Field, ValidationError
from app.auth.routes import _serialize_profile, ensure_user_defaults
from app.common.geo import is_valid_coordinate
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import (
    SavedLocation,
    SavedRoute,
    UserDevice,
    UserPreference,
    UserPrivacySetting,
)

users_bp = Blueprint("users", __name__, url_prefix="/api/v1/users")

VALID_MODES = {"walking", "cycling", "public_transit", "two_wheeler", "car"}


class UpdateProfileSchema(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    display_name: str | None = Field(default=None, min_length=2, max_length=80)
    phone_number: str | None = Field(default=None, max_length=30)
    home_city: str | None = Field(default=None, min_length=2, max_length=80)
    avatar_url: str | None = Field(default=None, max_length=500)


class PreferencesSchema(BaseModel):
    preferred_modes: list[str] | None = None
    prioritize_safety: bool | None = None
    prioritize_low_carbon: bool | None = None
    avoid_poor_lighting: bool | None = None
    distance_unit: str | None = Field(default=None, pattern="^(km|mi)$")
    avoid_stairs: bool | None = None
    wheelchair_friendly: bool | None = None
    prefer_accessible_transit: bool | None = None
    prefer_footpaths: bool | None = None
    reduce_walking: bool | None = None


class PrivacySchema(BaseModel):
    leaderboard_opt_in: bool | None = None
    share_anonymized_metrics: bool | None = None
    background_location_consent: bool | None = None


class SavedLocationSchema(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    address: str = Field(min_length=2, max_length=255)
    latitude: float
    longitude: float
    category: str = Field(default="custom", pattern="^(home|work|campus|custom)$")


class SavedRouteSchema(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    origin_name: str = Field(min_length=1, max_length=160)
    origin_lat: float
    origin_lng: float
    dest_name: str = Field(min_length=1, max_length=160)
    dest_lat: float
    dest_lng: float
    transport_mode: str


class DeviceSchema(BaseModel):
    expo_push_token: str = Field(min_length=8, max_length=255)
    platform: str = Field(pattern="^(android|ios|web)$")
    device_name: str | None = Field(default=None, max_length=100)


@users_bp.get("/me")
@require_auth
def get_me():
    ensure_user_defaults(g.current_user)
    db.session.commit()
    prefs = db.session.get(UserPreference, g.user_id)
    privacy = db.session.get(UserPrivacySetting, g.user_id)
    return api_response(
        {
            "profile": _serialize_profile(g.current_user),
            "preferences": {
                "preferred_modes": prefs.preferred_modes,
                "prioritize_safety": prefs.prioritize_safety,
                "prioritize_low_carbon": prefs.prioritize_low_carbon,
                "avoid_poor_lighting": prefs.avoid_poor_lighting,
                "distance_unit": prefs.distance_unit,
                "avoid_stairs": prefs.avoid_stairs,
                "wheelchair_friendly": prefs.wheelchair_friendly,
                "prefer_accessible_transit": prefs.prefer_accessible_transit,
                "prefer_footpaths": prefs.prefer_footpaths,
                "reduce_walking": prefs.reduce_walking,
            },
            "privacy": {
                "leaderboard_opt_in": privacy.leaderboard_opt_in,
                "share_anonymized_metrics": privacy.share_anonymized_metrics,
                "background_location_consent": privacy.background_location_consent,
                "dpdp_consent_version": privacy.dpdp_consent_version,
                "deletion_requested_at": privacy.deletion_requested_at.isoformat()
                if privacy.deletion_requested_at
                else None,
            },
        },
        message="User profile retrieved",
    )


@users_bp.patch("/me")
@require_auth
def update_me():
    try:
        body = UpdateProfileSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid profile update payload", 422, "validation_error", exc.errors())

    user = g.current_user
    if body.full_name is not None:
        user.full_name = body.full_name.strip()
    if body.display_name is not None:
        user.display_name = body.display_name.strip()
    if body.phone_number is not None:
        user.phone_number = body.phone_number.strip()
    if body.home_city is not None:
        user.home_city = body.home_city.strip()
    if body.avatar_url is not None:
        user.avatar_url = body.avatar_url.strip()
    db.session.commit()
    return api_response({"profile": _serialize_profile(user)}, message="Profile updated")


@users_bp.get("/preferences")
@require_auth
def get_preferences():
    ensure_user_defaults(g.current_user)
    db.session.commit()
    prefs = db.session.get(UserPreference, g.user_id)
    return api_response(
        {
            "preferred_modes": prefs.preferred_modes,
            "prioritize_safety": prefs.prioritize_safety,
            "prioritize_low_carbon": prefs.prioritize_low_carbon,
            "avoid_poor_lighting": prefs.avoid_poor_lighting,
            "distance_unit": prefs.distance_unit,
            "avoid_stairs": prefs.avoid_stairs,
            "wheelchair_friendly": prefs.wheelchair_friendly,
            "prefer_accessible_transit": prefs.prefer_accessible_transit,
            "prefer_footpaths": prefs.prefer_footpaths,
            "reduce_walking": prefs.reduce_walking,
        }
    )


@users_bp.put("/preferences")
@require_auth
def update_preferences():
    try:
        body = PreferencesSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid preferences payload", 422, "validation_error", exc.errors())

    ensure_user_defaults(g.current_user)
    prefs = db.session.get(UserPreference, g.user_id)
    if body.preferred_modes is not None:
        filtered = [m for m in body.preferred_modes if m in VALID_MODES]
        if not filtered:
            return api_error("Select at least one valid transport mode", 422, "invalid_modes")
        prefs.preferred_modes = filtered
    for attr in (
        "prioritize_safety",
        "prioritize_low_carbon",
        "avoid_poor_lighting",
        "distance_unit",
        "avoid_stairs",
        "wheelchair_friendly",
        "prefer_accessible_transit",
        "prefer_footpaths",
        "reduce_walking",
    ):
        val = getattr(body, attr)
        if val is not None:
            setattr(prefs, attr, val)
    db.session.commit()
    return api_response(
        {
            "preferred_modes": prefs.preferred_modes,
            "prioritize_safety": prefs.prioritize_safety,
            "prioritize_low_carbon": prefs.prioritize_low_carbon,
            "avoid_poor_lighting": prefs.avoid_poor_lighting,
            "distance_unit": prefs.distance_unit,
            "avoid_stairs": prefs.avoid_stairs,
            "wheelchair_friendly": prefs.wheelchair_friendly,
            "prefer_accessible_transit": prefs.prefer_accessible_transit,
            "prefer_footpaths": prefs.prefer_footpaths,
            "reduce_walking": prefs.reduce_walking,
        },
        message="Preferences updated",
    )


@users_bp.put("/privacy")
@require_auth
def update_privacy():
    try:
        body = PrivacySchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid privacy settings", 422, "validation_error", exc.errors())

    ensure_user_defaults(g.current_user)
    privacy = db.session.get(UserPrivacySetting, g.user_id)
    if body.leaderboard_opt_in is not None:
        privacy.leaderboard_opt_in = body.leaderboard_opt_in
    if body.share_anonymized_metrics is not None:
        privacy.share_anonymized_metrics = body.share_anonymized_metrics
    if body.background_location_consent is not None:
        privacy.background_location_consent = body.background_location_consent
        if body.background_location_consent:
            privacy.location_consent_at = datetime.now(timezone.utc)
    db.session.commit()
    return api_response(
        {
            "leaderboard_opt_in": privacy.leaderboard_opt_in,
            "share_anonymized_metrics": privacy.share_anonymized_metrics,
            "background_location_consent": privacy.background_location_consent,
        },
        message="Privacy settings updated",
    )


@users_bp.post("/me/delete-request")
@require_auth
def request_account_deletion():
    """Marks account for DPDP-compliant deletion and disables active access."""
    ensure_user_defaults(g.current_user)
    privacy = db.session.get(UserPrivacySetting, g.user_id)
    now = datetime.now(timezone.utc)
    privacy.deletion_requested_at = now
    privacy.leaderboard_opt_in = False
    g.current_user.account_status = "deleted"
    db.session.commit()
    return api_response(
        {"deletion_requested_at": now.isoformat(), "account_status": "deleted"},
        message="Account deletion recorded and access deactivated.",
    )


@users_bp.get("/saved-locations")
@require_auth
def list_saved_locations():
    rows = SavedLocation.query.filter_by(user_id=g.user_id).order_by(SavedLocation.created_at.desc()).all()
    return api_response(
        [
            {
                "id": r.id,
                "label": r.label,
                "address": r.address,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "category": r.category,
            }
            for r in rows
        ]
    )


@users_bp.post("/saved-locations")
@require_auth
def create_saved_location():
    try:
        body = SavedLocationSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid location input", 422, "validation_error", exc.errors())
    if not is_valid_coordinate(body.latitude, body.longitude):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    row = SavedLocation(user_id=g.user_id, **body.model_dump())
    db.session.add(row)
    db.session.commit()
    return api_response(
        {
            "id": row.id,
            "label": row.label,
            "address": row.address,
            "latitude": row.latitude,
            "longitude": row.longitude,
            "category": row.category,
        },
        message="Location saved",
        status_code=201,
    )


@users_bp.delete("/saved-locations/<location_id>")
@require_auth
def delete_saved_location(location_id: str):
    row = SavedLocation.query.filter_by(id=location_id, user_id=g.user_id).first()
    if not row:
        return api_error("Saved location not found", 404, "not_found")
    db.session.delete(row)
    db.session.commit()
    return api_response({"deleted": True}, message="Saved location removed")


@users_bp.get("/saved-routes")
@require_auth
def list_saved_routes():
    rows = SavedRoute.query.filter_by(user_id=g.user_id).order_by(SavedRoute.created_at.desc()).all()
    return api_response(
        [
            {
                "id": r.id,
                "title": r.title,
                "origin_name": r.origin_name,
                "origin_lat": r.origin_lat,
                "origin_lng": r.origin_lng,
                "dest_name": r.dest_name,
                "dest_lat": r.dest_lat,
                "dest_lng": r.dest_lng,
                "transport_mode": r.transport_mode,
            }
            for r in rows
        ]
    )


@users_bp.post("/saved-routes")
@require_auth
def create_saved_route():
    try:
        body = SavedRouteSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid route input", 422, "validation_error", exc.errors())
    if body.transport_mode not in VALID_MODES:
        return api_error("Unsupported transport mode", 422, "invalid_mode")
    if not (is_valid_coordinate(body.origin_lat, body.origin_lng) and is_valid_coordinate(body.dest_lat, body.dest_lng)):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    row = SavedRoute(user_id=g.user_id, **body.model_dump())
    db.session.add(row)
    db.session.commit()
    return api_response({"id": row.id, "title": row.title}, message="Route saved", status_code=201)


@users_bp.delete("/saved-routes/<route_id>")
@require_auth
def delete_saved_route(route_id: str):
    row = SavedRoute.query.filter_by(id=route_id, user_id=g.user_id).first()
    if not row:
        return api_error("Saved route not found", 404, "not_found")
    db.session.delete(row)
    db.session.commit()
    return api_response({"deleted": True}, message="Saved route removed")


@users_bp.post("/devices")
@require_auth
def register_device():
    try:
        body = DeviceSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid device payload", 422, "validation_error", exc.errors())

    device = UserDevice.query.filter_by(user_id=g.user_id, expo_push_token=body.expo_push_token).first()
    if not device:
        device = UserDevice(user_id=g.user_id, **body.model_dump())
        db.session.add(device)
    else:
        device.is_active = True
        device.device_name = body.device_name or device.device_name
        device.last_seen_at = datetime.now(timezone.utc)
    db.session.commit()
    return api_response({"id": device.id}, message="Device registered")
