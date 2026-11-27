from flask import Blueprint, current_app, request
from app.common.geo import is_valid_coordinate
from app.common.rate_limit import rate_limit
from app.common.responses import api_error, api_response
from app.middleware.auth import require_auth
from app.routes.providers import OverpassPlacesProvider, ProviderUnavailableError

places_bp = Blueprint("places", __name__, url_prefix="/api/v1/places")

VALID_CATEGORIES = {"all", "hospital", "police", "pharmacy", "fuel", "transit_station", "emergency"}


@places_bp.get("/nearby")
@require_auth
@rate_limit("nearby_places", max_requests=20, window_seconds=60)
def nearby_safe_places():
    try:
        lat = float(request.args["lat"])
        lon = float(request.args.get("lon") or request.args["lng"])
    except (KeyError, ValueError):
        return api_error("Valid lat and lon query parameters are required", 422, "invalid_coordinates")
    if not is_valid_coordinate(lat, lon):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    category = (request.args.get("category") or "all").lower()
    if category not in VALID_CATEGORIES:
        return api_error("Invalid safe place category", 422, "invalid_category")
    radius_m = min(10000, max(500, int(request.args.get("radius_m", 3000))))

    provider = OverpassPlacesProvider(
        base_url=current_app.config["OVERPASS_BASE_URL"],
        user_agent=current_app.config["GEOCODING_USER_AGENT"],
        timeout=current_app.config["EXTERNAL_HTTP_TIMEOUT_SECONDS"],
    )
    try:
        result = provider.find_nearby(lat=lat, lon=lon, category=category, radius_m=radius_m)
    except ProviderUnavailableError as exc:
        return api_error(str(exc), 503, "places_unavailable")

    return api_response(result, message="Nearby safe places retrieved")
