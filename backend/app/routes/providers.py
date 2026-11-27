from dataclasses import dataclass
import time
from typing import Protocol
import requests
from app.common.geo import haversine_km


class ProviderUnavailableError(Exception):
    """Raised when an external geocoding, routing, or POI provider cannot fulfill the request."""


@dataclass
class GeocodedPlace:
    display_name: str
    latitude: float
    longitude: float
    place_type: str = "general"
    locality: str | None = None
    city: str | None = None
    provider: str = "nominatim"


@dataclass
class RouteOption:
    id: str
    transport_mode: str
    distance_km: float
    duration_min: float
    geometry: list[list[float]]  # [[lat, lng], ...]
    provider: str
    summary: str


class GeocodingProvider(Protocol):
    def search(
        self, query: str, limit: int = 5, lat: float | None = None, lon: float | None = None, lang: str = "en"
    ) -> list[GeocodedPlace]: ...
    def reverse(self, lat: float, lng: float) -> GeocodedPlace: ...


class RoutingProvider(Protocol):
    def get_routes(
        self,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float,
        mode: str,
    ) -> list[RouteOption]: ...


class TTLCache:
    def __init__(self, ttl_seconds: int = 300, max_items: int = 256) -> None:
        self.ttl = ttl_seconds
        self.max_items = max_items
        self._store: dict[str, tuple[float, object]] = {}

    def get(self, key: str):
        entry = self._store.get(key)
        if not entry:
            return None
        ts, val = entry
        if time.monotonic() - ts > self.ttl:
            self._store.pop(key, None)
            return None
        return val

    def set(self, key: str, value: object) -> None:
        if len(self._store) >= self.max_items:
            oldest = min(self._store.items(), key=lambda kv: kv[1][0])[0]
            self._store.pop(oldest, None)
        self._store[key] = (time.monotonic(), value)


_GEOCODE_CACHE = TTLCache(ttl_seconds=300)
_PLACES_CACHE = TTLCache(ttl_seconds=300)


def classify_osm_place_type(osm_key: str | None, osm_value: str | None, name: str = "") -> str:
    val = (osm_value or "").lower()
    key = (osm_key or "").lower()
    lowered_name = name.lower()
    if val in {"aerodrome", "airport"} or "airport" in lowered_name:
        return "airport"
    if val in {"station", "halt", "tram_stop", "subway_entrance"} or "junction" in lowered_name or "railway" in lowered_name:
        return "railway_station"
    if val in {"bus_station", "bus_stop"} or "bus stand" in lowered_name or "isbt" in lowered_name:
        return "bus_station"
    if val in {"hospital", "clinic", "doctors"} or "hospital" in lowered_name:
        return "hospital"
    if val in {"college", "university", "school"} or any(k in lowered_name for k in ("iit ", "university", "college", "institute")):
        return "college"
    if val in {"restaurant", "cafe", "fast_food"}:
        return "restaurant"
    if key == "amenity" and val in {"police", "pharmacy", "fuel"}:
        return val
    return "general"


class PhotonGeocoder:
    """Fast OpenStreetMap prefix-autocomplete provider with Nominatim compatibility."""

    def __init__(self, base_url: str, user_agent: str, timeout: int = 8) -> None:
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        self.timeout = timeout

    def search(
        self,
        query: str,
        limit: int = 6,
        lat: float | None = None,
        lon: float | None = None,
        lang: str = "en",
    ) -> list[GeocodedPlace]:
        cache_key = f"photon:{query.lower()}:{round(lat, 2) if lat is not None else ''}:{round(lon, 2) if lon is not None else ''}:{lang}:{limit}"
        cached = _GEOCODE_CACHE.get(cache_key)
        if cached is not None:
            return cached

        params: dict[str, str | int | float] = {"q": query, "limit": limit, "lang": lang if lang in {"en", "de", "fr"} else "en"}
        if lat is not None and lon is not None:
            params["lat"] = lat
            params["lon"] = lon

        try:
            resp = requests.get(
                f"{self.base_url}/api/",
                params=params,
                headers={"User-Agent": self.user_agent},
                timeout=self.timeout,
            )
            resp.raise_for_status()
            payload = resp.json()
        except requests.RequestException as exc:
            raise ProviderUnavailableError("Autocomplete geocoding service is temporarily unavailable.") from exc

        results: list[GeocodedPlace] = []
        for feat in payload.get("features", []):
            props = feat.get("properties", {})
            coords = feat.get("geometry", {}).get("coordinates", [])
            if len(coords) < 2:
                continue
            name = props.get("name") or props.get("street") or props.get("city") or query
            locality = props.get("district") or props.get("locality") or props.get("suburb")
            city = props.get("city") or props.get("state")
            parts = [p for p in [name, locality, city, props.get("country")] if p]
            display = ", ".join(dict.fromkeys(parts))
            results.append(
                GeocodedPlace(
                    display_name=display or query,
                    latitude=float(coords[1]),
                    longitude=float(coords[0]),
                    place_type=classify_osm_place_type(props.get("osm_key"), props.get("osm_value"), display),
                    locality=locality,
                    city=city,
                    provider="photon",
                )
            )
        _GEOCODE_CACHE.set(cache_key, results)
        return results


class NominatimGeocoder:
    def __init__(self, base_url: str, user_agent: str, timeout: int = 8) -> None:
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        self.timeout = timeout

    def search(
        self,
        query: str,
        limit: int = 5,
        lat: float | None = None,
        lon: float | None = None,
        lang: str = "en",
    ) -> list[GeocodedPlace]:
        cache_key = f"nom:{query.lower()}:{round(lat, 2) if lat is not None else ''}:{round(lon, 2) if lon is not None else ''}:{lang}:{limit}"
        cached = _GEOCODE_CACHE.get(cache_key)
        if cached is not None:
            return cached

        params: dict[str, str | int] = {
            "q": query,
            "format": "jsonv2",
            "addressdetails": 1,
            "limit": limit,
            "countrycodes": "in",
            "accept-language": "hi,en" if lang == "hi" else "en,hi",
        }
        if lat is not None and lon is not None:
            params["viewbox"] = f"{lon - 0.5},{lat + 0.5},{lon + 0.5},{lat - 0.5}"

        try:
            resp = requests.get(
                f"{self.base_url}/search",
                params=params,
                headers={"User-Agent": self.user_agent},
                timeout=self.timeout,
            )
            resp.raise_for_status()
            items = resp.json()
        except requests.RequestException as exc:
            raise ProviderUnavailableError("Geocoding service is temporarily unavailable.") from exc

        places = []
        for item in items:
            addr = item.get("address", {})
            display = item.get("display_name", query)
            places.append(
                GeocodedPlace(
                    display_name=display,
                    latitude=float(item["lat"]),
                    longitude=float(item["lon"]),
                    place_type=classify_osm_place_type(item.get("category"), item.get("type"), display),
                    locality=addr.get("suburb") or addr.get("neighbourhood") or addr.get("city_district"),
                    city=addr.get("city") or addr.get("town") or addr.get("state_district"),
                    provider="nominatim",
                )
            )
        _GEOCODE_CACHE.set(cache_key, places)
        return places

    def reverse(self, lat: float, lng: float) -> GeocodedPlace:
        cache_key = f"rev:{round(lat, 4)}:{round(lng, 4)}"
        cached = _GEOCODE_CACHE.get(cache_key)
        if cached is not None:
            return cached

        try:
            resp = requests.get(
                f"{self.base_url}/reverse",
                params={"lat": lat, "lon": lng, "format": "jsonv2", "addressdetails": 1},
                headers={"User-Agent": self.user_agent},
                timeout=self.timeout,
            )
            resp.raise_for_status()
            item = resp.json()
        except requests.RequestException as exc:
            raise ProviderUnavailableError("Reverse geocoding service is temporarily unavailable.") from exc

        addr = item.get("address", {})
        place = GeocodedPlace(
            display_name=item.get("display_name", f"{lat:.5f}, {lng:.5f}"),
            latitude=lat,
            longitude=lng,
            place_type=classify_osm_place_type(item.get("category"), item.get("type"), item.get("display_name", "")),
            locality=addr.get("suburb") or addr.get("neighbourhood"),
            city=addr.get("city") or addr.get("town") or addr.get("state_district"),
            provider="nominatim",
        )
        _GEOCODE_CACHE.set(cache_key, place)
        return place


OSRM_PROFILE_MAP = {
    "walking": "foot",
    "cycling": "bike",
    "car": "driving",
    "two_wheeler": "driving",
    "public_transit": "driving",
}


class OSRMRoutingProvider:
    def __init__(self, base_url: str, user_agent: str, timeout: int = 8) -> None:
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        self.timeout = timeout

    def get_routes(
        self,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float,
        mode: str,
    ) -> list[RouteOption]:
        profile = OSRM_PROFILE_MAP.get(mode)
        if not profile:
            raise ProviderUnavailableError(f"Unsupported transport mode '{mode}'")

        coords = f"{origin_lng},{origin_lat};{dest_lng},{dest_lat}"
        try:
            resp = requests.get(
                f"{self.base_url}/route/v1/{profile}/{coords}",
                params={"alternatives": "true", "overview": "full", "geometries": "geojson"},
                headers={"User-Agent": self.user_agent},
                timeout=self.timeout,
            )
            resp.raise_for_status()
            data = resp.json()
        except requests.RequestException as exc:
            raise ProviderUnavailableError("Route planning service is temporarily unavailable.") from exc

        if data.get("code") != "Ok" or not data.get("routes"):
            raise ProviderUnavailableError("No navigable route returned by routing provider.")

        options: list[RouteOption] = []
        for idx, route in enumerate(data["routes"]):
            distance_km = round(float(route["distance"]) / 1000.0, 2)
            raw_duration_min = float(route["duration"]) / 60.0
            if mode == "public_transit":
                duration_min = round(max(raw_duration_min, (distance_km / 18.0) * 60.0 + 4.0), 1)
                summary = "Transit corridor road estimate (OSRM)"
            elif mode == "two_wheeler":
                duration_min = round(raw_duration_min * 0.9, 1)
                summary = "Two-wheeler road corridor (OSRM)"
            else:
                duration_min = round(raw_duration_min, 1)
                summary = f"{mode.replace('_', ' ').title()} route via OpenStreetMap"

            geo_coords = [[pt[1], pt[0]] for pt in route["geometry"]["coordinates"]]
            options.append(
                RouteOption(
                    id=f"{mode}-{idx + 1}",
                    transport_mode=mode,
                    distance_km=distance_km,
                    duration_min=duration_min,
                    geometry=geo_coords,
                    provider=f"osrm/{profile}",
                    summary=summary,
                )
            )
        return options


OVERPASS_CATEGORY_FILTERS = {
    "hospital": 'node["amenity"~"hospital|clinic"](around:{radius},{lat},{lon});',
    "police": 'node["amenity"="police"](around:{radius},{lat},{lon});',
    "pharmacy": 'node["amenity"="pharmacy"](around:{radius},{lat},{lon});',
    "fuel": 'node["amenity"="fuel"](around:{radius},{lat},{lon});',
    "transit_station": 'node["railway"~"station|subway_entrance"](around:{radius},{lat},{lon});node["amenity"="bus_station"](around:{radius},{lat},{lon});',
    "emergency": 'node["amenity"~"hospital|police|fire_station"](around:{radius},{lat},{lon});',
}


class OverpassPlacesProvider:
    def __init__(self, base_url: str, user_agent: str, timeout: int = 10) -> None:
        self.base_url = base_url
        self.user_agent = user_agent
        self.timeout = timeout

    def find_nearby(self, lat: float, lon: float, category: str = "all", radius_m: int = 3000) -> dict:
        cache_key = f"overpass:{round(lat, 3)}:{round(lon, 3)}:{category}:{radius_m}"
        cached = _PLACES_CACHE.get(cache_key)
        if cached is not None:
            return cached

        if category == "all":
            body_filters = "".join(
                tmpl.format(radius=radius_m, lat=lat, lon=lon)
                for k, tmpl in OVERPASS_CATEGORY_FILTERS.items()
                if k != "emergency"
            )
        else:
            tmpl = OVERPASS_CATEGORY_FILTERS.get(category)
            if not tmpl:
                raise ProviderUnavailableError(f"Unsupported safe-place category '{category}'")
            body_filters = tmpl.format(radius=radius_m, lat=lat, lon=lon)

        query = f"[out:json][timeout:10];({body_filters});out body 40;"
        try:
            resp = requests.post(
                self.base_url,
                data={"data": query},
                headers={"User-Agent": self.user_agent},
                timeout=self.timeout,
            )
            resp.raise_for_status()
            data = resp.json()
        except requests.RequestException as exc:
            raise ProviderUnavailableError("Nearby safe places lookup is temporarily unavailable.") from exc

        places = []
        for el in data.get("elements", []):
            tags = el.get("tags", {})
            plat = el.get("lat")
            plon = el.get("lon")
            if plat is None or plon is None:
                continue
            amenity = tags.get("amenity") or tags.get("railway") or "facility"
            mapped_cat = (
                "transit_station"
                if amenity in {"station", "subway_entrance", "bus_station"}
                else amenity
            )
            opening_hours = tags.get("opening_hours")
            places.append(
                {
                    "id": f"osm-{el.get('id')}",
                    "name": tags.get("name") or mapped_cat.replace("_", " ").title(),
                    "category": mapped_cat,
                    "latitude": float(plat),
                    "longitude": float(plon),
                    "distance_km": round(haversine_km(lat, lon, float(plat), float(plon)), 2),
                    "address": tags.get("addr:full") or tags.get("addr:street") or tags.get("addr:city"),
                    "phone": tags.get("phone") or tags.get("contact:phone"),
                    "opening_hours": opening_hours if opening_hours else "Operating hours unavailable",
                    "hours_verified": bool(opening_hours),
                    "is_24_7": opening_hours == "24/7",
                    "source": "OpenStreetMap Overpass API",
                }
            )
        places.sort(key=lambda p: p["distance_km"])
        result = {
            "places": places[:30],
            "source": "OpenStreetMap Overpass API",
            "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        _PLACES_CACHE.set(cache_key, result)
        return result
