# PAATHAI v1.1 — Feature Implementation Plan

**Baseline Audited:** PAATHAI v1.0-beta.1 (`c64d3d9`)  
**Goal:** Upgrade PAATHAI incrementally without rebuilding existing modules, breaking EAS APK compatibility, or weakening Auth/RLS/RBAC.

---

## Priority Implementation Order (Phase C)

1. **Database & Models (`0004_v1_1_upgrade.sql` + `backend/app/models.py`)**
   - Extend `saved_locations`, `user_preferences`, `hazard_reports`, `journey_alerts`.
   - Add `user_recent_searches`, `journey_guardian_settings`, `travel_budgets`, `travel_expenses`, `offline_sync_events`, `mobility_challenges`, `challenge_participants`.
   - Apply RLS policies for all new user-owned and public-read tables.

2. **Smart Location Autocomplete & Predictive Search**
   - Backend `locations` blueprint (`/api/v1/locations/autocomplete`, `/reverse-geocode`, `/recent`, `/favourites`, `/favourites/<id>`).
   - Multi-provider OSM geocoding (`PhotonGeocoder` prefix search + `NominatimGeocoder` fallback) with 5-minute TTL cache, `(lat, lon)` proximity ranking, Hindi/English support (`lang`), place-type classification, and recent/favourite integration.
   - Mobile debounced (300 ms) autocomplete component with abort/stale-response protection, clear button, category icons, recent/favourite quick chips, loading/empty/error states, and manual tap-on-map selection via `PaathaiMap`.

3. **Intelligent Route Comparison & Accessibility Routing**
   - Upgrade `/api/v1/routes/alternatives` to classify routes into `fastest`, `safest`, `cheapest`, `greenest`, `balanced`, compute honest cost notes (no fabricated transit fares; distance-based fuel estimate only when explicitly labeled as estimate or `null` when fare data unavailable), and respect `user_preferences` accessibility flags (`avoid_stairs`, `wheelchair_friendly`, `prefer_accessible_transit`, `prefer_footpaths`, `reduce_walking`) with explicit `"Accessibility data unavailable"` indicator when OSM tag coverage is absent.
   - Upgrade `mobile/app/trips/results.tsx` with side-by-side comparison cards and category filter pills, plus `mobile/app/trips/preferences.tsx` accessibility toggles.

4. **Nearby Safe Places**
   - Backend `/api/v1/places/nearby` backed by cached OSM Overpass API (`hospital`, `police`, `pharmacy`, `fuel`, `transit_station`, `emergency`) with distance sorting, source attribution, cached timestamp, and strict `opening_hours` honesty (never labels 24/7 unless OSM tag confirms).
   - New mobile screen `mobile/app/safety/places.tsx` with map & list views and one-tap route launch.

5. **Journey Guardian**
   - Backend `/api/v1/safety/guardian/settings`, `/api/v1/safety/guardian/evaluate`, `/api/v1/safety/guardian/check-in` monitoring route deviation, unexpected long stops, and delayed arrival with deduplicated check-in prompts before trusted-contact escalation.
   - Mobile `mobile/app/trips/tracking.tsx` integration + `mobile/app/safety/guardian.tsx` settings screen.

6. **Offline Emergency Access & Sync Queue**
   - Mobile AsyncStorage cache (`offlineCache.ts`) storing trusted contacts, last active/planned route, safety instructions, and queued offline reports/trip-events/expenses (`offlineSync.ts`).
   - Backend `/api/v1/sync/batch` idempotent sync endpoint backed by `offline_sync_events` (prevents duplicate sync awards/writes).
   - Dedicated `mobile/app/safety/offline.tsx` screen clearly separating offline/queued actions from server-confirmed deliveries.

7. **PAATHAI AI Voice Assistant**
   - Backend `/api/v1/assistant/interpret` supporting Hindi & English mobility intents (`go_home`, `safest_route`, `nearest_hospital`, `co2_estimate`, `start_journey`, `share_trip`, `help`), returning structured actions + confirmation requirement for sensitive actions (never auto-triggering SOS on ambiguous speech).
   - Mobile `mobile/app/assistant/index.tsx` with text input, Hindi/English voice command presets, `expo-speech` audio readout, and action confirmation.

8. **Travel Budget & Expense Tracker**
   - Backend `/api/v1/budget` & `/api/v1/expenses` for setting weekly/monthly budgets, recording actual fuel, transit fares, tolls, and parking, and comparing estimated vs actual spend.
   - Mobile `mobile/app/budget/index.tsx` screen.

9. **Community Road Intelligence (AI Draft Classification)**
   - Backend `/api/v1/reports/classify-draft` heuristic/optional-AI category + severity suggestion that always requires explicit user confirmation before `POST /api/v1/reports`.
   - Upgrade `mobile/app/crowd/index.tsx` with AI suggestion confirmation flow and expanded hazard categories.

10. **Green Mobility Challenges**
    - Backend `/api/v1/challenges`, `/api/v1/challenges/<id>/join`, `/api/v1/challenges/<id>/claim` integrated with `trips` and `award_points_idempotent` (`transaction_type='challenge_bonus'`).
    - Mobile `mobile/app/rewards/challenges.tsx` + links from Home/Rewards/Dashboard.

11. **Admin Analytics & Operations Upgrade**
    - Extend `/api/v1/admin/analytics` and `admin/src/App.tsx` with mobility mode breakdown, hazard category breakdown, AI suggestion review stats, environmental impact totals, SOS lifecycle summary, and backend health checks.
