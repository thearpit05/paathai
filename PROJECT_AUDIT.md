# PAATHAI — Project Audit (Phase 0)

**Product:** PAATHAI (*Smarter. Safer. Greener.*)  
**Audit Date:** 2026-11-26  
**Workspace Root:** `C:\Users\24f30\.gemini\antigravity\scratch\paathai`  

---

## 1. Existing State Inspection

Upon inspecting the environment and default workspace (`C:\Users\24f30\.gemini\antigravity\scratch`):
- **What exists:** No pre-existing PAATHAI or GENESIS HTML/CSS/JS prototype files, backend code, database schemas, or Git history were found in the workspace. The user explicitly instructed to **create the project from the beginning**.
- **What works:** Baseline local runtimes detected: `Node v24.21.0`, `npm 11.19.0`, `Python 3.11.8`, `git 2.51.2`.
- **What is missing / needs to be built:**
  - Complete native Android-first React Native + Expo + TypeScript mobile application (`mobile/`).
  - Modular Flask REST API backend (`backend/`) with versioned `/api/v1/*` endpoints.
  - Supabase PostgreSQL schema migrations + Row Level Security (RLS) policies (`supabase/migrations/`).
  - Protected web-based Admin Dashboard (`admin/`).
  - Automated backend and frontend test suites.
  - Complete product, security, privacy, API, and release documentation.

## 2. Prototype Feature Parity Target (GENESIS → PAATHAI)

Because no legacy files were present, all reference capabilities must be engineered cleanly in native React Native + backend services (without any WebView wrapper or mixed GENESIS branding):
- Home Dashboard with quick trip planning, Crowd Insights, safety summary, eco summary, and rewards preview.
- Smart Route Planning with real geocoding, multi-modal transport preferences, and OSRM/open routing alternatives.
- Interactive Native Map (`react-native-maps` + OSM tile/provider abstraction + GeoJSON overlays).
- Live GPS Trip Tracking with backend-validated trip completion.
- Community Hazard Reporting with image uploads, moderation workflow, duplicate checks, and verification statuses.
- Environmental Impact Engine with versioned, documented emission factors.
- Transactional Eco Points Ledger & Reward Redemption.
- Trusted Contacts, Journey Sharing, and SOS Incident Workflow.

## 3. External Services & Credentials Required

| Service / Credential | Purpose | Status in Environment | Placeholder Var |
|---|---|---|---|
| Supabase Project URL & Anon Key | Mobile Auth & client-safe reads | Not configured (needs user project) | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` |
| Supabase Service Role Key / Postgres URI | Backend privileged DB & Storage ops | Not configured (backend only) | `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` |
| Supabase JWT Secret | Backend JWT verification | Not configured | `SUPABASE_JWT_SECRET` |
| Routing Provider (OSRM / OpenRouteService) | Real route geometry & ETAs | Public OSRM / configurable URL behind adapter | `ROUTING_PROVIDER_URL`, `ORS_API_KEY` (optional) |
| Geocoding Provider (Nominatim / Photon) | Place search & reverse geocoding | Configurable HTTP provider behind adapter | `GEOCODING_PROVIDER_URL`, `GEOCODING_USER_AGENT` |
| Push Notifications (Expo Push / FCM) | Trip, hazard, and SOS alerts | Requires Expo project / FCM credentials for device push | `EXPO_ACCESS_TOKEN`, `FCM_SERVER_KEY` |
| Android Build Toolchain (`adb`, Android SDK, EAS) | Local emulator / physical APK/AAB builds | `adb`, `java`, `gradle`, `ANDROID_HOME` not installed locally; EAS CLI/account needed for cloud builds | `EAS_PROJECT_ID` |

## 4. Technical Risks & Mitigations

1. **Public OSM / OSRM Rate Limits:** Public demo servers throttle heavy traffic. *Mitigation:* Wrap routing & geocoding behind provider interfaces (`RoutingProvider`, `GeocodingProvider`) with timeouts, caching, User-Agent compliance, and honest unavailable states (never fake routes).
2. **Local Android SDK Missing:** `adb` and `ANDROID_HOME` are not installed on this host. *Mitigation:* Configure full `app.json` / `eas.json` for EAS Build (`development`, `preview`, `production`), validate TypeScript/Jest/Expo bundling locally, and document exact physical-device / EAS build verification steps as unverified until run with Android SDK / EAS credentials.
3. **Database & Auth Offline / Unconfigured Supabase:** Without live Supabase credentials, local tests must still verify API, RBAC, transaction atomicity, and business logic. *Mitigation:* Build SQLAlchemy models & service layer compatible with PostgreSQL/Supabase **and** SQLite test runner for automated integration tests, plus complete SQL migrations with RLS for Supabase deployment.
4. **SOS & Safety Liability:** Cannot claim 24/7 emergency dispatch or police dispatch without verified integrations. *Mitigation:* Clearly track delivery states (`created`, `notification_pending`, `notification_sent`, `acknowledged`, `resolved`, `cancelled`) and never fabricate emergency delivery.

## 5. Recommended Implementation Sequence

1. **Phase 1:** Repository structure, Flask modular monolith, Supabase SQL schema/migrations, Expo Router TypeScript project, and Design System tokens.
2. **Phase 2:** Reusable UI component library and all native mobile screens & navigation.
3. **Phase 3:** Auth integration, user profiles, preferences, privacy settings, and RLS policies.
4. **Phase 4:** Geocoding, OSRM routing alternatives, transparent safety scoring engine, and versioned emission-factor eco engine.
5. **Phase 5:** GPS trip tracking, backend trip validation, trusted contacts, journey sharing, and SOS workflow.
6. **Phase 6:** Community hazard reporting, image upload validation, votes, and moderation lifecycle.
7. **Phase 7:** Immutable points ledger, transactional reward redemption, leaderboards, and user analytics.
8. **Phase 8:** Protected Web Admin Dashboard + RBAC + immutable audit logs.
9. **Phase 9–10:** Automated test suites, security audit, documentation suite, and Android release configuration.
