# PAATHAI — Technical Decisions Log

| ID | Decision | Rationale | Reversible? |
|---|---|---|---|
| TD-01 | Greenfield structured monorepo (`mobile/`, `backend/`, `admin/`, `supabase/`) | No pre-existing GENESIS/PAATHAI files were present; separates mobile, API, web admin, and SQL migrations cleanly. | Yes |
| TD-02 | Modular Monolith Flask API (`/api/v1/*`) | Faster iteration, unified transaction management, lower ops overhead for Beta v1.0 than microservices. | Yes |
| TD-03 | Dual DB Dialect Compatibility (Supabase PostgreSQL primary + SQLite test engine) | Enables real Supabase PostgreSQL + RLS in staging/prod while allowing deterministic, fast automated `pytest` execution locally without live Supabase credentials. | Yes |
| TD-04 | Provider Abstractions for Routing (OSRM) and Geocoding (Nominatim/Photon) | Public OSM/OSRM endpoints cannot guarantee production SLAs; interfaces make switching to self-hosted OSRM, Mapbox, or Google Routes seamless. | Yes |
| TD-05 | Explicit `DEMO_MODE` Flag Disabled by Default in Production | Ensures production never silently returns mock routes, fake GPS, or simulated SOS deliveries when upstream providers fail. | Yes |
| TD-06 | Immutable Points Ledger (`point_transactions`) + Cached Balance Check | Prevents race conditions, negative balances, and duplicate trip/redemption awards via database transactions. | Yes |
| TD-07 | Separate Web Admin App (`admin/`) | Keeps privileged moderation, user status, and audit tools completely isolated from the consumer Android APK. | Yes |
| TD-08 | `react-native-maps` with custom OSM/standard tile support + GeoJSON overlays | Avoids WebView embedding while preserving OSM compatibility and native Android map performance. | Yes |
