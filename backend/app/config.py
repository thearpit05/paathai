import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


def _normalize_database_url(raw: str) -> str:
    cleaned = (raw or "").strip()
    if not cleaned:
        return "sqlite:///paathai_dev.db"
    if cleaned.startswith("postgres://"):
        return cleaned.replace("postgres://", "postgresql://", 1)
    return cleaned


@dataclass
class Config:
    APP_SECRET_KEY: str = os.getenv("APP_SECRET_KEY", "dev-only-insecure-secret-change-me-32chars")
    SQLALCHEMY_DATABASE_URI: str = _normalize_database_url(os.getenv("DATABASE_URL", "sqlite:///paathai_dev.db"))
    SQLALCHEMY_TRACK_MODIFICATIONS: bool = False

    API_VERSION: str = os.getenv("API_VERSION", "v1")
    FLASK_ENV: str = os.getenv("FLASK_ENV", "development")
    DEMO_MODE: bool = os.getenv("DEMO_MODE", "false").lower() == "true"
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    CORS_ORIGINS: str = os.getenv(
        "CORS_ORIGINS",
        "*" if os.getenv("FLASK_ENV", "development") == "production" else "http://localhost:5173,http://localhost:8081,http://localhost:19006",
    )

    # Supabase
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
    SUPABASE_ANON_KEY: str = os.getenv("SUPABASE_ANON_KEY", "")
    SUPABASE_SERVICE_ROLE_KEY: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    SUPABASE_JWT_SECRET: str = os.getenv("SUPABASE_JWT_SECRET", "")
    SUPABASE_STORAGE_BUCKET: str = os.getenv("SUPABASE_STORAGE_BUCKET", "hazard-evidence")

    # Local dev/test JWT fallback (explicitly gated off in production)
    ALLOW_LOCAL_AUTH: bool = os.getenv("ALLOW_LOCAL_AUTH", "true").lower() == "true"
    LOCAL_JWT_SECRET: str = os.getenv("LOCAL_JWT_SECRET", "paathai-local-dev-jwt-secret-key-min-32-chars")
    JWT_EXPIRY_SECONDS: int = int(os.getenv("JWT_EXPIRY_SECONDS", "86400"))

    # External Mapping / Routing / Places
    ROUTING_PROVIDER: str = os.getenv("ROUTING_PROVIDER", "osrm")
    OSRM_BASE_URL: str = os.getenv("OSRM_BASE_URL", "https://router.project-osrm.org")
    GEOCODING_PROVIDER: str = os.getenv("GEOCODING_PROVIDER", "photon")
    PHOTON_BASE_URL: str = os.getenv("PHOTON_BASE_URL", "https://photon.komoot.io")
    NOMINATIM_BASE_URL: str = os.getenv("NOMINATIM_BASE_URL", "https://nominatim.openstreetmap.org")
    OVERPASS_BASE_URL: str = os.getenv("OVERPASS_BASE_URL", "https://overpass-api.de/api/interpreter")
    GEOCODING_USER_AGENT: str = os.getenv("GEOCODING_USER_AGENT", "PAATHAI-Beta/1.1")
    EXTERNAL_HTTP_TIMEOUT_SECONDS: int = int(os.getenv("EXTERNAL_HTTP_TIMEOUT_SECONDS", "8"))

    # Notifications
    EXPO_PUSH_URL: str = os.getenv("EXPO_PUSH_URL", "https://exp.host/--/api/v2/push/send")
    EXPO_ACCESS_TOKEN: str = os.getenv("EXPO_ACCESS_TOKEN", "")

    # Upload constraints
    MAX_UPLOAD_BYTES: int = 5 * 1024 * 1024  # 5 MB
    UPLOAD_LOCAL_DIR: str = os.getenv("UPLOAD_LOCAL_DIR", "uploads")


class TestConfig(Config):
    __test__ = False
    TESTING: bool = True
    FLASK_ENV: str = "testing"
    SQLALCHEMY_DATABASE_URI: str = "sqlite:///:memory:"
    ALLOW_LOCAL_AUTH: bool = True
    DEMO_MODE: bool = False
