from datetime import datetime, timezone
from flask import Blueprint, current_app, g, request
from pydantic import BaseModel, Field, ValidationError
from app.common.geo import haversine_km, is_valid_coordinate
from app.common.rate_limit import rate_limit
from app.common.responses import api_error, api_response
from app.extensions import db
from app.middleware.auth import require_auth
from app.models import SavedLocation, UserRecentSearch
from app.routes.providers import NominatimGeocoder, PhotonGeocoder, ProviderUnavailableError

locations_bp = Blueprint("locations", __name__, url_prefix="/api/v1/locations")


class RecentSearchSchema(BaseModel):
    query_text: str = Field(min_length=1, max_length=200)
    display_name: str = Field(min_length=1, max_length=255)
    locality: str | None = Field(default=None, max_length=120)
    city: str | None = Field(default=None, max_length=120)
    place_type: str = Field(default="general", max_length=40)
    latitude: float
    longitude: float


class FavouriteLocationSchema(BaseModel):
    label: str = Field(min_length=1, max_length=80)
    address: str = Field(min_length=2, max_length=255)
    latitude: float
    longitude: float
    category: str = Field(default="custom", pattern="^(home|work|campus|custom)$")
    place_type: str = Field(default="general", max_length=40)
    locality: str | None = Field(default=None, max_length=120)
    city: str | None = Field(default=None, max_length=120)


def _photon() -> PhotonGeocoder:
    return PhotonGeocoder(
        base_url=current_app.config["PHOTON_BASE_URL"],
        user_agent=current_app.config["GEOCODING_USER_AGENT"],
        timeout=current_app.config["EXTERNAL_HTTP_TIMEOUT_SECONDS"],
    )


def _nominatim() -> NominatimGeocoder:
    return NominatimGeocoder(
        base_url=current_app.config["NOMINATIM_BASE_URL"],
        user_agent=current_app.config["GEOCODING_USER_AGENT"],
        timeout=current_app.config["EXTERNAL_HTTP_TIMEOUT_SECONDS"],
    )


@locations_bp.get("/autocomplete")
@require_auth
@rate_limit("location_autocomplete", max_requests=60, window_seconds=60)
def autocomplete():
    query = (request.args.get("q") or "").strip()
    if len(query) < 1:
        return api_error("Search query must be at least 1 character", 422, "invalid_query")

    lat_raw = request.args.get("lat")
    lon_raw = request.args.get("lon")
    lang = (request.args.get("lang") or "en").lower()
    limit = min(12, max(1, int(request.args.get("limit", 8))))

    user_lat: float | None = None
    user_lon: float | None = None
    if lat_raw is not None and lon_raw is not None:
        try:
            user_lat, user_lon = float(lat_raw), float(lon_raw)
            if not is_valid_coordinate(user_lat, user_lon):
                return api_error("Coordinates out of bounds", 422, "invalid_coordinates")
        except ValueError:
            return api_error("Invalid lat/lon parameters", 422, "invalid_coordinates")

    q_lower = query.lower()
    suggestions: list[dict] = []
    seen_keys: set[str] = set()

    # 1. Include matching user favourites (SavedLocation)
    for fav in SavedLocation.query.filter_by(user_id=g.user_id).all():
        if q_lower in fav.label.lower() or q_lower in fav.address.lower():
            key = f"{round(fav.latitude, 4)}:{round(fav.longitude, 4)}"
            seen_keys.add(key)
            suggestions.append(
                {
                    "id": fav.id,
                    "display_name": f"{fav.label} — {fav.address}",
                    "locality": fav.locality,
                    "city": fav.city,
                    "place_type": fav.category if fav.category in {"home", "work"} else fav.place_type,
                    "latitude": fav.latitude,
                    "longitude": fav.longitude,
                    "distance_km": round(haversine_km(user_lat, user_lon, fav.latitude, fav.longitude), 2)
                    if user_lat is not None and user_lon is not None
                    else None,
                    "source": "favourite",
                }
            )

    # 2. Include matching recent searches
    recent_rows = (
        UserRecentSearch.query.filter_by(user_id=g.user_id)
        .order_by(UserRecentSearch.searched_at.desc())
        .limit(20)
        .all()
    )
    for rec in recent_rows:
        if q_lower in rec.display_name.lower() or q_lower in rec.query_text.lower():
            key = f"{round(rec.latitude, 4)}:{round(rec.longitude, 4)}"
            if key in seen_keys:
                continue
            seen_keys.add(key)
            suggestions.append(
                {
                    "id": rec.id,
                    "display_name": rec.display_name,
                    "locality": rec.locality,
                    "city": rec.city,
                    "place_type": rec.place_type,
                    "latitude": rec.latitude,
                    "longitude": rec.longitude,
                    "distance_km": round(haversine_km(user_lat, user_lon, rec.latitude, rec.longitude), 2)
                    if user_lat is not None and user_lon is not None
                    else None,
                    "source": "recent",
                }
            )

    # 3. Query live OSM geocoding (Photon prefix search -> Nominatim fallback)
    provider_places = []
    provider_error = None
    try:
        provider_places = _photon().search(query, limit=limit, lat=user_lat, lon=user_lon, lang=lang)
    except ProviderUnavailableError as exc:
        provider_error = str(exc)

    if not provider_places:
        try:
            provider_places = _nominatim().search(query, limit=limit, lat=user_lat, lon=user_lon, lang=lang)
            provider_error = None
        except ProviderUnavailableError as exc:
            if not suggestions:
                return api_error(str(exc), 503, "geocoding_unavailable")
            provider_error = str(exc)

    for p in provider_places:
        key = f"{round(p.latitude, 4)}:{round(p.longitude, 4)}"
        if key in seen_keys:
            continue
        seen_keys.add(key)
        suggestions.append(
            {
                "display_name": p.display_name,
                "locality": p.locality,
                "city": p.city,
                "place_type": p.place_type,
                "latitude": p.latitude,
                "longitude": p.longitude,
                "distance_km": round(haversine_km(user_lat, user_lon, p.latitude, p.longitude), 2)
                if user_lat is not None and user_lon is not None
                else None,
                "source": p.provider,
            }
        )

    # Rank saved/recent first, then prefix match & proximity
    def rank_key(item: dict):
        src_prio = 0 if item["source"] == "favourite" else (1 if item["source"] == "recent" else 2)
        prefix_prio = 0 if item["display_name"].lower().startswith(q_lower) else 1
        dist = item["distance_km"] if item["distance_km"] is not None else 99999.0
        return (src_prio, prefix_prio, dist)

    suggestions.sort(key=rank_key)
    return api_response(
        {
            "query": query,
            "suggestions": suggestions[:limit],
            "provider_warning": provider_error,
        },
        message="Autocomplete suggestions retrieved",
    )


@locations_bp.get("/reverse-geocode")
@require_auth
@rate_limit("location_reverse", max_requests=30, window_seconds=60)
def reverse_geocode():
    try:
        lat = float(request.args["lat"])
        lon = float(request.args.get("lon") or request.args["lng"])
    except (KeyError, ValueError):
        return api_error("Valid lat and lon query parameters are required", 422, "invalid_coordinates")
    if not is_valid_coordinate(lat, lon):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")
    try:
        place = _nominatim().reverse(lat, lon)
    except ProviderUnavailableError as exc:
        return api_error(str(exc), 503, "geocoding_unavailable")
    return api_response(
        {
            "display_name": place.display_name,
            "locality": place.locality,
            "city": place.city,
            "place_type": place.place_type,
            "latitude": place.latitude,
            "longitude": place.longitude,
            "provider": place.provider,
        }
    )


@locations_bp.get("/recent")
@require_auth
def list_recent():
    rows = (
        UserRecentSearch.query.filter_by(user_id=g.user_id)
        .order_by(UserRecentSearch.searched_at.desc())
        .limit(10)
        .all()
    )
    return api_response(
        [
            {
                "id": r.id,
                "query_text": r.query_text,
                "display_name": r.display_name,
                "locality": r.locality,
                "city": r.city,
                "place_type": r.place_type,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "searched_at": r.searched_at.isoformat(),
            }
            for r in rows
        ]
    )


@locations_bp.post("/recent")
@require_auth
def record_recent():
    try:
        body = RecentSearchSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid recent search payload", 422, "validation_error", exc.errors())
    if not is_valid_coordinate(body.latitude, body.longitude):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    existing = UserRecentSearch.query.filter_by(
        user_id=g.user_id, display_name=body.display_name
    ).first()
    if existing:
        existing.query_text = body.query_text
        existing.searched_at = datetime.now(timezone.utc)
        row = existing
    else:
        row = UserRecentSearch(user_id=g.user_id, **body.model_dump())
        db.session.add(row)
    db.session.commit()
    return api_response({"id": row.id}, message="Recent search saved", status_code=201)


@locations_bp.get("/favourites")
@require_auth
def list_favourites():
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
                "place_type": r.category if r.category in {"home", "work"} else r.place_type,
                "locality": r.locality,
                "city": r.city,
            }
            for r in rows
        ]
    )


@locations_bp.post("/favourites")
@require_auth
def add_favourite():
    try:
        body = FavouriteLocationSchema.model_validate(request.get_json(silent=True) or {})
    except ValidationError as exc:
        return api_error("Invalid favourite location payload", 422, "validation_error", exc.errors())
    if not is_valid_coordinate(body.latitude, body.longitude):
        return api_error("Coordinates out of bounds", 422, "invalid_coordinates")

    row = SavedLocation(user_id=g.user_id, is_favourite=True, **body.model_dump())
    db.session.add(row)
    db.session.commit()
    return api_response(
        {"id": row.id, "label": row.label, "address": row.address, "latitude": row.latitude, "longitude": row.longitude, "category": row.category},
        message="Favourite place saved",
        status_code=201,
    )


@locations_bp.delete("/favourites/<location_id>")
@require_auth
def delete_favourite(location_id: str):
    row = SavedLocation.query.filter_by(id=location_id, user_id=g.user_id).first()
    if not row:
        return api_error("Favourite location not found", 404, "not_found")
    db.session.delete(row)
    db.session.commit()
    return api_response({"deleted": True}, message="Favourite location removed")
