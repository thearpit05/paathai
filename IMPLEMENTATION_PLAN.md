# PAATHAI — Implementation Plan

## Phase 0: Audit & Planning (Current)
- Initialize repository and Git checkpoint.
- Author `PROJECT_AUDIT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `TECHNICAL_DECISIONS.md`, and `DEVELOPMENT_STATUS.md`.

## Phase 1: Project Foundation
- Scaffold `backend/` modular Flask app with config, extensions, error handling, request IDs, logging, and health endpoint.
- Author complete PostgreSQL/Supabase migrations (`supabase/migrations/`) including RLS policies and seed emission factors.
- Scaffold `mobile/` Expo + TypeScript + Expo Router project with compatible SDK dependencies.
- Build `mobile/src/design-system/` (theme, tokens, reusable components).
- Scaffold `admin/` React + Vite + TypeScript web dashboard foundation.

## Phase 2: UI Implementation (Mobile)
- Build all Auth & Onboarding screens (Splash, 3 Onboarding slides, Login, Register, Forgot Password, Email Verification, Permission Intro, Location Permission).
- Build 5 Primary Tabs (`Home`, `Rank`, `Dashboard`, `Profile`, `About`).
- Build Stack Screens (`Plan Your Trip`, `Transport Preferences`, `Route Results`, `Ride Tracking`, `Trip Summary`, `Crowd Insights`, `Rewards`, `Saved Routes`, `Notifications`, `Settings`, `Trusted Contacts`, `SOS`).

## Phase 3: Authentication & Database Integration
- Backend JWT / Supabase token verification + local dev JWT mode gated behind explicit environment config.
- Profile, preferences, privacy settings, saved locations, and data/account deletion endpoints.
- Mobile auth store, `expo-secure-store` persistence, token refresh, and route guards.

## Phase 4: Mapping, Routing, Safety & Eco Engines
- Provider-abstracted geocoding (`Nominatim`/`Photon`) and routing (`OSRM`) with multi-modal alternatives.
- Transparent Route Safety Scoring service (factors, confidence, timestamps, caveats).
- Versioned Emission Factors table & Eco Impact calculation service.
- Wire mobile `Plan Your Trip`, `Transport Preferences`, and `Route Results` to real backend endpoints.

## Phase 5: Live Journey & Safety (GPS + SOS)
- Backend trip lifecycle (`/trips/start`, `/trips/{id}/locations`, `/trips/{id}/complete`) with anti-fraud distance/speed validation.
- Trusted contacts CRUD, journey sharing tokens, deviation/stop alerts, and SOS incident state machine.
- Mobile `Ride Tracking`, `Trip Summary`, `Trusted Contacts`, and `SOS` confirmation/status UI.

## Phase 6: Community Intelligence
- Hazard reporting API with image validation, duplicate proximity check, expiry, community confirmation votes, and rate limiting.
- Mobile `Crowd Insights` map & list filters, report submission modal/screen, and status badges.

## Phase 7: Rewards, Badges, Leaderboard & Analytics
- Immutable `point_transactions` ledger, atomic reward redemption (`SELECT ... FOR UPDATE` / conditional balance update), badge evaluator, opt-in paginated leaderboard, and server-side analytics.
- Wire mobile `Rewards`, `Rank`, and `Dashboard` screens.

## Phase 8: Admin & Startup Operations
- Protected `/api/v1/admin/*` endpoints with RBAC and immutable `audit_logs`.
- Full Web Admin UI for moderation, users, rewards, redemptions, SOS monitoring, and platform health.

## Phase 9: Testing, Security Audit & Documentation
- Comprehensive `pytest` suite (auth, RBAC, IDOR, double redemption, duplicate trip completion, rate limiting, SQL injection/validation).
- Mobile Jest / TypeScript checks (`tsc --noEmit`, component & validation tests).
- Admin TypeScript & build verification.
- Complete all 15 required markdown documents.

## Phase 10: Android Beta Release Readiness
- Configure `app.json` (`com.paathai.mobile`, permissions, splash, adaptive icon, versionCode) and `eas.json`.
- Verify bundle export / prebuild checks possible in local environment and document physical device / EAS steps honestly.
