# PAATHAI — Database Changelog

## v1.1 Migration (`supabase/migrations/0004_v1_1_upgrade.sql`)

### Extended Existing Tables (Non-Breaking `ADD COLUMN IF NOT EXISTS`)
- `saved_locations`: added `place_type TEXT DEFAULT 'general'`, `locality TEXT`, `city TEXT`, `is_favourite BOOLEAN NOT NULL DEFAULT TRUE`.
- `user_preferences`: added `avoid_stairs BOOLEAN NOT NULL DEFAULT FALSE`, `wheelchair_friendly BOOLEAN NOT NULL DEFAULT FALSE`, `prefer_accessible_transit BOOLEAN NOT NULL DEFAULT FALSE`, `prefer_footpaths BOOLEAN NOT NULL DEFAULT FALSE`, `reduce_walking BOOLEAN NOT NULL DEFAULT FALSE`.
- `journey_alerts`: added `requires_check_in BOOLEAN NOT NULL DEFAULT FALSE`, `user_confirmed_safe_at TIMESTAMPTZ`, `escalated_at TIMESTAMPTZ`, `dedupe_key TEXT`.
- `hazard_reports`: added `ai_suggested_category TEXT`, `ai_confidence DOUBLE PRECISION`, `ai_user_confirmed BOOLEAN NOT NULL DEFAULT FALSE`.

### New Tables (With Foreign Keys, Indexes & RLS)
- `user_recent_searches` — User's recent geocoded search selections (deduped by `(user_id, display_name)`).
- `journey_guardian_settings` — Per-user deviation/stop/delay monitoring thresholds and escalation toggles.
- `travel_budgets` — Weekly/monthly travel spending budgets (`budget_inr`, `period`).
- `travel_expenses` — Recorded fuel, transit, toll, and parking expenses (`actual_cost_inr`, `estimated_cost_inr`, optional `trip_id`).
- `offline_sync_events` — Idempotent `(user_id, client_event_id)` ledger preventing duplicate sync processing.
- `mobility_challenges` — Weekly walking, cycling, transit, streak, and CO2 milestone challenges (seeded idempotently).
- `challenge_participants` — Opt-in user challenge progress and idempotent reward claim state.
