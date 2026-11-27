from flask import Blueprint, current_app, g, request
from pydantic import BaseModel, Field, ValidationError
from app.common.geo import is_valid_coordinate
from app.common.rate_limit import rate_limit
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import EmissionFactor, UserPreference
from app.routes.eco_engine import calculate_environmental_impact
from app.routes.providers import NominatimGeocoder, OSRMRoutingProvider, ProviderUnavailableError
from app.routes.safety_engine import score_route_safety

routes_bp = Blueprint("routes", __name__, url_prefix="/api/v1/routes")

VALID_MODES = {"walking", "cycling", "public_transit", "two_wheeler", "car"}

# Documented average Indian urban fuel cost benchmarks (estimate only; transit fares NOT fabricated)
ESTIMATED_FUEL_INR_PER_KM = {
    "walking": 0.0,
    "cycling": 0.0,
    "two_wheeler": 2.4,
    "car": 8.5,
}


class RouteSearchSchema(BaseModel):
    origin_lat: float
    origin_lng: float
    dest_lat: float
    dest_lng: float
    modes: list[str] = Field(default_factory=lambda: ["walking", "cycling", "public_transit"])
    avoid_stairs: bool | None = None
    wheelchair_friendly: bool | None = None
    prefer_accessible_transit: bool | None = None
    prefer_footpaths: bool | None = None
    reduce_walking: bool | None = None


class RouteSafetyRequestSchema(BaseModel):
    geometry: list[list[float]] = Field(min_length=2)


def _get_geocoder() -> NominatimGeocoder:
    return NominatimGeocoder(
        base_url=current_app.config["NOMINATIM_BASE_URL"],
        user_agent=current_app.config["GEOCODING_USER_AGENT"],
        timeout=current_app.config["EXTERNAL_HTTP_TIMEOUT_SECONDS"],
    )


def _get_router() -> OSRMRoutingProvider:
    return OSRMRoutingProvider(
        base_url=current_app.config["OSRM_BASE_URL"],
        user_agent=current_app.config["GEOCODING_USER_AGENT"],
        timeout=current_app.config["EXTERNAL_HTTP_TIMEOUT_SECONDS"],
    )


def _estimate_route_cost(mode: str, distance_km: float) -> dict:
    if mode in ("walking", "cycling"):
        return {
            "estimated_inr": 0.0,
            "is_estimate": False,
            "data_available": True,
            "note": "Zero direct fuel/fare cost.",
        }
    if mode == "public_transit":
        return {
            "estimated_inr": None,
            "is_estimate": False,
            "data_available": False,
            "note": "Live transit fare data unavailable; varies by city & operator.",
        }
    rate = ESTIMATED_FUEL_INR_PER_KM.get(mode)
    return {
        "estimated_inr": round(distance_km * rate, 1) if rate is not None else None,
        "is_estimate": True,
        "data_available": rate is not None,
        "note": f"Approximate fuel benchmark (~INR {rate}/km); excludes tolls/parking.",
    }


def _accessibility_assessment(mode: str, distance_km: float, prefs: dict) -> dict:
    requested = [k for k, v in prefs.items() if v]
    if not requested:
        return {
            "status": "not_requested",
            "data_available": False,
            "message": "No accessibility constraints active.",
        }
    warnings = []
    if prefs.get("reduce_walking") and mode == "walking" and distance_km > 1.5:
        warnings.append("Walking distance exceeds 1.5 km.")
    return {
        "status": "data_unavailable",
        "data_available": False,
        "requested_preferences": requested,
        "warnings": warnings,
        "message": "Accessibility data unavailable from OSRM road graph (step/curb/ramp metadata not verified).",
    }


def _classify_alternatives(alternatives: list[dict]) -> list[dict]:
    if not alternatives:
        return alternatives
    fastest_id = min(alternatives, key=lambda a: a["duration_min"])["id"]
    safest_id = max(alternatives, key=lambda a: (a["safety"]["safety_score"] or 0.0, -a["duration_min"]))["id"]
    greenest_id = max(alternatives, key=lambda a: (a["environmental_impact"]["estimated_co2_saved_kg"], -a["duration_min"]))["id"]
    cheapest_candidates = [a for a in alternatives if a["cost_estimate"]["estimated_inr"] is not None]
    cheapest_id = min(cheapest_candidates, key=lambda a: a["cost_estimate"]["estimated_inr"])["id"] if cheapest_candidates else None

    # Balanced score combining normalized duration, safety, and CO2 saved
    max_dur = max(a["duration_min"] for a in alternatives) or 1.0
    max_co2 = max(a["environmental_impact"]["estimated_co2_saved_kg"] for a in alternatives) or 1.0
    balanced_id = max(
        alternatives,
        key=lambda a: (
            (1.0 - (a["duration_min"] / max_dur)) * 0.35
            + ((a["safety"]["safety_score"] or 50.0) / 100.0) * 0.35
            + (a["environmental_impact"]["estimated_co2_saved_kg"] / max_co2) * 0.30
        ),
    )["id"]

    for alt in alternatives:
        tags = []
        if alt["id"] == fastest_id:
            tags.append("fastest")
        if alt["id"] == safest_id:
            tags.append("safest")
        if alt["id"] == cheapest_id:
            tags.append("cheapest")
        if alt["id"] == greenest_id:
            tags.append("greenest")
        if alt["id"] == balanced_id:
            tags.append("balanced")
        alt["recommended_categories"] = tags
    return alternatives


@routes_bp.get("/geocode")
@require_auth
@rate_limit("geocode", max_requests=30, window_seconds=60)
def geocode():
    query = (request.args.get("q") or "").strip()
    if len(query) < 2:
        return api_error("Search query must be at least 2 characters", 422, "invalid_query")
    limit = min(10, max(1, int(request.args.get("limit", 5))))

    try:
        places = _get_geocoder().search(query, limit=limit)
    except ProviderUnavailableError as exc:
        return api_error(str(exc), 503, "geocoding_unavailable")

    return api_response(
        [
            {
                "display_name": p.display_name,
                "latitude": p.latitude,
                "longitude": p.longitude,
                "place_type": p.place_type,
                "provider": p.provider,
            }
            for p in places
        ],
        message="Locations found",
    )


@routes_bp.get("/reverse")
@require_auth
@rate_limit("reverse_geocode", max_requests=30, window_seconds=60)
def reverse_geocode():
    try:
        lat = float(request.args["lat"])
        lng = float(request.args["lng"])
    except (KeyError, ValueError):
        return api_error("Valid lat and lng query parameters are required", 422, "invalid_coordinates")
    if not is_valid_coordinate(lat, lng):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    try:
        place = _get_geocoder().reverse(lat, lng)
    except ProviderUnavailableError as exc:
        return api_error(str(exc), 503, "geocoding_unavailable")

    return api_response(
        {
            "display_name": place.display_name,
            "latitude": place.latitude,
            "longitude": place.longitude,
            "provider": place.provider,
        }
    )


@routes_bp.post("/alternatives")
@routes_bp.post("/search")
@require_auth
@rate_limit("route_search", max_requests=25, window_seconds=60)
def search_routes():
    try:
        body = RouteSearchSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid route search parameters", 422, "validation_error", exc.errors())

    if not (is_valid_coordinate(body.origin_lat, body.origin_lng) and is_valid_coordinate(body.dest_lat, body.dest_lng)):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    modes = [m for m in body.modes if m in VALID_MODES]
    if not modes:
        return api_error("Provide at least one valid transport mode", 422, "invalid_modes")

    user_pref = db.session.get(UserPreference, g.user_id)
    access_prefs = {
        "avoid_stairs": body.avoid_stairs if body.avoid_stairs is not None else bool(user_pref and user_pref.avoid_stairs),
        "wheelchair_friendly": body.wheelchair_friendly if body.wheelchair_friendly is not None else bool(user_pref and user_pref.wheelchair_friendly),
        "prefer_accessible_transit": body.prefer_accessible_transit if body.prefer_accessible_transit is not None else bool(user_pref and user_pref.prefer_accessible_transit),
        "prefer_footpaths": body.prefer_footpaths if body.prefer_footpaths is not None else bool(user_pref and user_pref.prefer_footpaths),
        "reduce_walking": body.reduce_walking if body.reduce_walking is not None else bool(user_pref and user_pref.reduce_walking),
    }

    router = _get_router()
    alternatives = []
    warnings = []

    for mode in modes:
        try:
            options = router.get_routes(body.origin_lat, body.origin_lng, body.dest_lat, body.dest_lng, mode)
        except ProviderUnavailableError as exc:
            warnings.append({"mode": mode, "reason": str(exc)})
            continue

        for opt in options:
            eco = calculate_environmental_impact(mode, opt.distance_km)
            safety = score_route_safety(opt.geometry)
            cost = _estimate_route_cost(mode, opt.distance_km)
            accessibility = _accessibility_assessment(mode, opt.distance_km, access_prefs)
            route_warnings = list(accessibility.get("warnings", []))
            if safety.get("nearby_verified_incidents", 0) > 0:
                route_warnings.append(f"{safety['nearby_verified_incidents']} verified hazard(s) along corridor.")
            alternatives.append(
                {
                    "id": opt.id,
                    "transport_mode": opt.transport_mode,
                    "distance_km": opt.distance_km,
                    "duration_min": opt.duration_min,
                    "geometry": opt.geometry,
                    "provider": opt.provider,
                    "summary": opt.summary,
                    "environmental_impact": eco,
                    "safety": safety,
                    "cost_estimate": cost,
                    "accessibility": accessibility,
                    "route_warnings": route_warnings,
                    "recommended_categories": [],
                }
            )

    if not alternatives:
        return api_error(
            "Route planning is temporarily unavailable from routing providers.",
            503,
            "routing_unavailable",
            details={"mode_errors": warnings},
        )

    _classify_alternatives(alternatives)
    return api_response(
        {"alternatives": alternatives, "warnings": warnings},
        message="Route alternatives retrieved",
    )


@routes_bp.post("/safety")
@require_auth
def evaluate_route_safety():
    try:
        body = RouteSafetyRequestSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Route geometry is required", 422, "validation_error", exc.errors())
    return api_response(score_route_safety(body.geometry), message="Route safety evaluated")


@routes_bp.get("/emission-factors")
def list_emission_factors():
    rows = EmissionFactor.query.filter_by(is_active=True).order_by(EmissionFactor.transport_mode).all()
    return api_response(
        [
            {
                "transport_mode": r.transport_mode,
                "co2_kg_per_pkm": r.co2_kg_per_pkm,
                "baseline_car_kg_per_pkm": r.baseline_car_kg_per_pkm,
                "source_name": r.source_name,
                "reference_date": r.reference_date.isoformat(),
                "calculation_method": r.calculation_method,
                "unit": r.unit,
                "version": r.version,
            }
            for r in rows
        ],
        message="Active emission factors retrieved",
    )
