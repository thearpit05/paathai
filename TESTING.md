# PAATHAI — Testing Guide & Verification Report

## Automated Test Suites

### 1. Backend (`backend/tests/test_api.py`)
Executed via:
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests -v
```
Covers:
- Health check & documented emission factors (`walking`, `cycling`, `public_transit`, `two_wheeler`, `car`)
- Registration DPDP consent enforcement, login, token refresh, email verification, and unauthenticated blocking
- Honest `503 routing_unavailable` on OSRM outage + real route alternative eco & safety scoring
- GPS breadcrumb drift (`>120m`), duplicate (`<5m`), and teleport (`>5km`) filtering
- Speed-spoofing rejection (`points_awarded == 0`) & idempotent trip completion (no double points)
- IDOR prevention across trusted contacts & SOS incidents + honest `not_configured` SMS status
- Community report file-type validation, self-vote prevention (`403`), admin RBAC (`403` for regular users), atomic reward redemption, idempotent replay, insufficient balance blocking (`400`), and opt-in leaderboard privacy

### 2. Mobile (`mobile/tests/schemas.test.ts`)
Executed via `npm run typecheck` and `npm test` in `mobile/`.

### 3. Admin (`admin/`)
Executed via `npm run build` (`tsc && vite build`) in `admin/`.
