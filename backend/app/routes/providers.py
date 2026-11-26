from dataclasses import dataclass
from typing import Protocol
import requests


class ProviderUnavailableError(Exception):
    """Raised when an external geocoding or routing provider cannot fulfill the request."""


@dataclass
class GeocodedPlace:
    display_name: str
    latitude: float
    longitude: float
    place_type: str | None = None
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
    def search(self, query: str, limit: int = 5) -> list[GeocodedPlace]: ...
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


class NominatimGeocoder:
    def __init__(self, base_url: str, user_agent: str, timeout: int = 8) -> None:
        self.base_url = base_url.rstrip("/")
        self.user_agent = user_agent
        self.timeout = timeout

    def search(self, query: str, limit: int = 5) -> list[GeocodedPlace]:
        try:
            resp = requests.get(
                f"{self.base_url}/search",
                params={"q": query, "format": "jsonv2", "limit": limit, "countrycodes": "in"},
                headers={"User-Agent": self.user_agent},
                timeout=self.timeout,
            )
            resp.raise_for_status()
            items = resp.json()
        except requests.RequestException as exc:
            raise ProviderUnavailableError("Geocoding service is temporarily unavailable.") from exc

        return [
            GeocodedPlace(
                display_name=item.get("display_name", query),
                latitude=float(item["lat"]),
                longitude=float(item["lon"]),
                place_type=item.get("type"),
                provider="nominatim",
            )
            for item in items
        ]

    def reverse(self, lat: float, lng: float) -> GeocodedPlace:
        try:
            resp = requests.get(
                f"{self.base_url}/reverse",
                params={"lat": lat, "lon": lng, "format": "jsonv2"},
                headers={"User-Agent": self.user_agent},
                timeout=self.timeout,
            )
            resp.raise_for_status()
            item = resp.json()
        except requests.RequestException as exc:
            raise ProviderUnavailableError("Reverse geocoding service is temporarily unavailable.") from exc

        return GeocodedPlace(
            display_name=item.get("display_name", f"{lat:.5f}, {lng:.5f}"),
            latitude=lat,
            longitude=lng,
            place_type=item.get("type"),
            provider="nominatim",
        )


OSRM_PROFILE_MAP = {
    "walking": "foot",
    "cycling": "bike",
    "car": "driving",
    "two_wheeler": "driving",
    "public_transit": "driving",  # Road corridor geometry via OSRM; labeled honestly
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
            # Adjust realistic speed estimate when using OSRM driving road graph for public transit or walking/cycling fallback
            if mode == "public_transit":
                # Urban bus/transit corridor average ~18 km/h including stops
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
