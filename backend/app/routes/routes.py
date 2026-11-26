from flask import Blueprint, current_app, request
from pydantic import BaseModel, Field, ValidationError
from app.common.geo import is_valid_coordinate
from app.common.rate_limit import rate_limit
from app.common.responses import api_error, api_response
from app.middleware.auth import require_auth
from app.models import EmissionFactor
from app.routes.eco_engine import calculate_environmental_impact
from app.routes.providers import NominatimGeocoder, OSRMRoutingProvider, ProviderUnavailableError
from app.routes.safety_engine import score_route_safety

routes_bp = Blueprint("routes", __name__, url_prefix="/api/v1/routes")

VALID_MODES = {"walking", "cycling", "public_transit", "two_wheeler", "car"}


class RouteSearchSchema(BaseModel):
    origin_lat: float
    origin_lng: float
    dest_lat: float
    dest_lng: float
    modes: list[str] = Field(default_factory=lambda: ["walking", "cycling", "public_transit"])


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
                }
            )

    if not alternatives:
        return api_error(
            "Route planning is temporarily unavailable from routing providers.",
            503,
            "routing_unavailable",
            details={"mode_errors": warnings},
        )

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
