# PAATHAI — Database Schema Reference

Migrations live in `supabase/migrations/`:
- `0001_initial_schema.sql` — 28 normalized tables across Auth/Users, Mobility, Safety, Community, Sustainability, Rewards, Notifications, and Administration.
- `0002_rls_policies.sql` — Row Level Security policies + `public_leaderboard_view`.
- `0003_seed_reference_data.sql` — Seed emission factors (`2024.1`), badges, and starter rewards.

## Key Tables & Constraints

| Domain | Tables | Key Integrity Rules |
|---|---|---|
| Auth & Users | `profiles`, `user_preferences`, `user_privacy_settings`, `trusted_contacts`, `user_devices` | `profiles.points_balance >= 0`; users cannot update own `points_balance` under RLS |
| Mobility | `saved_locations`, `saved_routes`, `trips`, `trip_locations`, `trip_events` | Trips validated server-side; `trip_locations` indexed on `(trip_id, recorded_at)` |
| Safety & SOS | `sos_incidents`, `sos_notifications`, `journey_shares`, `journey_alerts` | Token-scoped journey sharing with expiry; SOS states tracked transparently |
| Community | `hazard_reports`, `hazard_images`, `hazard_verifications`, `report_votes` | PostGIS `GIST` index on `geom`; 1 vote per `(report_id, user_id)`; image `<= 5MB` |
| Sustainability | `emission_factors`, `environmental_metrics` | Versioned factor references (`co2_kg_per_pkm`, `baseline_car_kg_per_pkm`, `source_name`) |
| Rewards | `point_transactions`, `rewards`, `reward_redemptions`, `badges`, `user_badges` | Unique `(user_id, transaction_type, reference_type, reference_id)` prevents double awards; unique `idempotency_key` on redemptions |
| Admin | `admin_roles`, `audit_logs`, `moderation_actions` | Immutable audit trail recording actor, role, target, and mandatory reason |
