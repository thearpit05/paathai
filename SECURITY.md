# PAATHAI — Security Posture & Controls

## Implemented Controls
1. **Authentication & Session Security:** Bearer JWT authentication (`PyJWT`), `expo-secure-store` token persistence on Android, automatic refresh flow, and suspended/deleted account rejection in `require_auth`.
2. **Authorization & IDOR Prevention:** Every user-owned query (`trips`, `trusted_contacts`, `saved_locations`, `saved_routes`, `sos_incidents`, `notifications`) filters explicitly by `user_id == g.user_id`.
3. **Database Row Level Security (`0002_rls_policies.sql`):** RLS enabled on 28 tables; `profiles_update_own` prevents client-side mutation of `points_balance`; `admin_roles`, `audit_logs`, and `moderation_actions` restricted to admins.
4. **Transactional Integrity:**
   - Trip completion uses unique ledger constraint `(user_id, transaction_type, reference_type, reference_id)` to prevent duplicate point awards.
   - Reward redemption uses atomic conditional `UPDATE profiles SET points_balance = points_balance - cost WHERE points_balance >= cost` + `idempotency_key` to prevent race conditions, double redemption, and negative balances.
5. **Input & File Validation:** Pydantic schema validation on all JSON payloads; hazard image uploads restricted to JPEG/PNG/WebP `<= 5 MB` with `secure_filename`.
6. **Abuse Prevention:** Sliding-window rate limiting on registration, login, password reset, geocoding, route search, hazard reporting, voting, and SOS triggering.
7. **Secret & Log Hygiene:** `.env` gitignored; `SUPABASE_SERVICE_ROLE_KEY` never referenced in `mobile/` or `admin/`; `StructuredJsonFormatter` redacts Bearer tokens and secret keys in logs.
8. **RBAC & Immutable Audits:** All `/api/v1/admin/*` endpoints enforce `require_admin` and write `AuditLog` entries with mandatory reasons.

## Production Pre-Launch Checklist
- Set `ALLOW_LOCAL_AUTH=false` and configure `SUPABASE_JWT_SECRET` in production `.env`.
- Enforce TLS/HTTPS termination in front of Gunicorn/Flask.
- Replace in-memory `InMemoryRateLimiter` with Redis-backed storage when scaling past 1 backend worker.
