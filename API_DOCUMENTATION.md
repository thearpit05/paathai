# PAATHAI — API Documentation (`v1`)

Base URL: `/api/v1`  
Envelope:
```json
{
  "success": true,
  "data": {},
  "message": "Operation completed",
  "error": null,
  "request_id": "uuid"
}
```
Authentication: `Authorization: Bearer <JWT>` (Supabase JWT or dev-only local JWT when `ALLOW_LOCAL_AUTH=true`).

---

## Endpoints Summary

### System
- `GET /health` — Service health, environment, and `demo_mode` status.

### Authentication (`/auth`)
- `POST /auth/register` — Register user (requires `dpdp_consent: true`, password `>= 8` chars). Rate limited.
- `POST /auth/login` — Authenticate and issue access + refresh tokens. Rate limited.
- `POST /auth/refresh` — Exchange refresh token for fresh access token.
- `POST /auth/verify-email` — Mark local dev email verified.
- `POST /auth/forgot-password` — Queue reset request without leaking email existence.
- `GET /auth/profile` — Fetch authenticated profile.
- `POST /auth/logout` — Logout acknowledgement.

### Users (`/users`)
- `GET /users/me`, `PATCH /users/me` — Read/update profile.
- `GET /users/preferences`, `PUT /users/preferences` — Preferred transport modes & routing weights.
- `PUT /users/privacy` — `leaderboard_opt_in`, `share_anonymized_metrics`, `background_location_consent`.
- `POST /users/me/delete-request` — DPDP Act account deactivation & deletion request.
- `GET/POST /users/saved-locations`, `DELETE /users/saved-locations/{id}`
- `GET/POST /users/saved-routes`, `DELETE /users/saved-routes/{id}`
- `POST /users/devices` — Register Expo push token.

### Routes & Sustainability (`/routes`)
- `GET /routes/geocode?q=...&limit=5` — Address/landmark search (Nominatim). Returns `503` if unavailable.
- `GET /routes/reverse?lat=...&lng=...` — Reverse geocode coordinates.
- `POST /routes/alternatives` (alias `/routes/search`) — Multi-modal OSRM routes + eco impact + safety score.
- `POST /routes/safety` — Score an arbitrary polyline against nearby active reports.
- `GET /routes/emission-factors` — Publicly documented active emission factors.

### Trips (`/trips`)
- `GET /trips` — Paginated user trip history.
- `POST /trips/start` — Create active trip.
- `GET /trips/{id}` — Trip details + GPS breadcrumbs.
- `POST /trips/{id}/locations` — Batch GPS breadcrumb upload (rejects >120m accuracy drift, <5m duplicates, >5km teleports; logs deviation alerts).
- `POST /trips/{id}/pause`, `POST /trips/{id}/resume`
- `POST /trips/{id}/complete` — Idempotent server-side distance/speed validation, CO2 calculation, Eco Points credit, and badge evaluation.

### Safety & SOS (`/safety`, `/sos`)
- `GET/POST /safety/contacts`, `PATCH/DELETE /safety/contacts/{id}` — Manage up to 5 trusted contacts.
- `POST /safety/journeys`, `GET /safety/journeys/{share_token}`, `POST /safety/journeys/{id}/stop` — Live trip sharing.
- `GET/POST /sos`, `GET /sos/{id}`, `POST /sos/{id}/cancel`, `POST /sos/{id}/resolve` — SOS incident lifecycle with honest notification status.

### Community Reports (`/reports`)
- `GET /reports` / `GET /reports/nearby?lat=...&lng=...&radius_km=10` — Active reports with `is_verified` status.
- `POST /reports` — Submit JSON or multipart report (JPEG/PNG/WebP `<= 5MB`, duplicate proximity check). Rate limited.
- `GET /reports/{id}` — Single report details.
- `POST /reports/{id}/vote` — `confirm` or `dispute` (blocked for report author).

### Rewards, Leaderboard & Analytics
- `GET /rewards`, `GET /rewards/balance`, `POST /rewards/redeem`, `GET /rewards/history`, `GET /rewards/badges`
- `GET /leaderboard?period=weekly|monthly|all_time` — Opt-in users only.
- `GET /analytics/overview`, `GET /analytics/weekly`, `GET /analytics/monthly`
- `GET /notifications`, `POST /notifications/{id}/read`, `GET/PUT /notifications/preferences`

### Administration (`/admin`) — Requires `moderator`, `admin`, or `super_admin`
- `GET /admin/analytics`
- `GET /admin/users`, `PATCH /admin/users/{id}/status`, `POST /admin/users/{id}/points`
- `GET /admin/reports`, `POST /admin/reports/{id}/moderate`
- `GET/POST /admin/rewards`
- `GET /admin/sos`, `POST /admin/sos/{id}/status`
- `GET /admin/audit-logs`
