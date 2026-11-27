# PAATHAI — API Changelog (v1.1)

All endpoints continue to return the standard envelope `{ "success", "data", "message", "error", "request_id" }` and require `Authorization: Bearer <JWT>`.

## New & Upgraded Endpoints

### Locations & Autocomplete (`/api/v1/locations`)
- `GET /api/v1/locations/autocomplete?q=...&lat=...&lon=...&lang=en` — Predictive OSM search (Photon + Nominatim fallback) + saved favourites & recent history, 5-min TTL cache, proximity scoring, and place category icons. Supports 1+ character queries.
- `GET /api/v1/locations/reverse-geocode?lat=...&lon=...` — Reverse geocode coordinates.
- `GET /api/v1/locations/recent` / `POST /api/v1/locations/recent` — List and record recent search selections.
- `GET /api/v1/locations/favourites`, `POST /api/v1/locations/favourites`, `DELETE /api/v1/locations/favourites/<id>` — Reuses `saved_locations` cleanly.

### Route Comparison & Accessibility (`/api/v1/routes`)
- `POST /api/v1/routes/alternatives` — Upgraded to return `recommended_categories` (`fastest`, `safest`, `cheapest`, `greenest`, `balanced`), honest `cost_estimate` (labeled estimate or `unavailable` for transit), and `accessibility` status (`"Accessibility data unavailable"` when OSM tags are absent).

### Nearby Safe Places (`/api/v1/places`)
- `GET /api/v1/places/nearby?lat=...&lon=...&category=...&radius_m=3000` — Live Overpass API OSM facilities (`hospital`, `police`, `pharmacy`, `fuel`, `transit_station`, `emergency`) with distance, attribution, cached timestamp, and strict `opening_hours` honesty.

### Journey Guardian (`/api/v1/safety/guardian`)
- `GET /api/v1/safety/guardian/settings`, `PUT /api/v1/safety/guardian/settings`
- `POST /api/v1/safety/guardian/evaluate` — Evaluates active trip deviation, unexpected long stop, and ETA delay with deduplicated check-in alerts.
- `POST /api/v1/safety/guardian/check-in` — User confirms safety (`safe`) or requests escalation (`escalate`) for an alert.

### Offline Sync (`/api/v1/sync`)
- `POST /api/v1/sync/batch` — Idempotent replay-safe synchronization of queued offline hazard reports, trip events, and expenses.

### AI Voice Assistant (`/api/v1/assistant`)
- `POST /api/v1/assistant/interpret` — Hindi & English mobility command interpreter returning structured intent, context-aware response, TTS summary, and `requires_confirmation` for sensitive actions.

### Travel Budget & Expenses (`/api/v1/budget`, `/api/v1/expenses`)
- `GET /api/v1/budget`, `PUT /api/v1/budget`
- `GET /api/v1/expenses`, `POST /api/v1/expenses`, `DELETE /api/v1/expenses/<id>`

### Community Road Intelligence (`/api/v1/reports`)
- `POST /api/v1/reports/classify-draft` — Optional AI/heuristic category + severity suggestion requiring explicit user confirmation before submission.
- `POST /api/v1/reports` — Extended to record optional `ai_suggested_category`, `ai_confidence`, `ai_user_confirmed`.

### Eco Challenges (`/api/v1/challenges`)
- `GET /api/v1/challenges`, `POST /api/v1/challenges/<id>/join`, `POST /api/v1/challenges/<id>/claim` — Credits `challenge_bonus` via immutable `point_transactions` ledger.

### Admin Analytics (`/api/v1/admin/analytics`)
- Extended with `mode_breakdown`, `hazard_categories`, `ai_assisted_reports`, `total_co2_saved_kg`, and `sos_by_status`.
