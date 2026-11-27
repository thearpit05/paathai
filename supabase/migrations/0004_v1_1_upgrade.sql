-- PAATHAI v1.1 Upgrade Migration
-- Migration: 0004_v1_1_upgrade.sql
-- Extends existing tables non-destructively and introduces v1.1 modules with RLS.

-- 1. Extend existing tables
ALTER TABLE saved_locations ADD COLUMN IF NOT EXISTS place_type TEXT NOT NULL DEFAULT 'general';
ALTER TABLE saved_locations ADD COLUMN IF NOT EXISTS locality TEXT;
ALTER TABLE saved_locations ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE saved_locations ADD COLUMN IF NOT EXISTS is_favourite BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS avoid_stairs BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS wheelchair_friendly BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS prefer_accessible_transit BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS prefer_footpaths BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS reduce_walking BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE journey_alerts ADD COLUMN IF NOT EXISTS requires_check_in BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE journey_alerts ADD COLUMN IF NOT EXISTS user_confirmed_safe_at TIMESTAMPTZ;
ALTER TABLE journey_alerts ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ;
ALTER TABLE journey_alerts ADD COLUMN IF NOT EXISTS dedupe_key TEXT;

ALTER TABLE hazard_reports ADD COLUMN IF NOT EXISTS ai_suggested_category TEXT;
ALTER TABLE hazard_reports ADD COLUMN IF NOT EXISTS ai_confidence DOUBLE PRECISION;
ALTER TABLE hazard_reports ADD COLUMN IF NOT EXISTS ai_user_confirmed BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Recent location searches
CREATE TABLE IF NOT EXISTS user_recent_searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    query_text TEXT NOT NULL,
    display_name TEXT NOT NULL,
    locality TEXT,
    city TEXT,
    place_type TEXT NOT NULL DEFAULT 'general',
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    searched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_recent_searches_user ON user_recent_searches(user_id, searched_at DESC);

-- 3. Journey Guardian per-user monitoring settings
CREATE TABLE IF NOT EXISTS journey_guardian_settings (
    user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    monitor_route_deviation BOOLEAN NOT NULL DEFAULT TRUE,
    monitor_long_stops BOOLEAN NOT NULL DEFAULT TRUE,
    monitor_arrival_delay BOOLEAN NOT NULL DEFAULT TRUE,
    stop_threshold_minutes INTEGER NOT NULL DEFAULT 10 CHECK (stop_threshold_minutes BETWEEN 3 AND 60),
    delay_threshold_minutes INTEGER NOT NULL DEFAULT 15 CHECK (delay_threshold_minutes BETWEEN 5 AND 120),
    require_check_in_before_escalation BOOLEAN NOT NULL DEFAULT TRUE,
    escalate_to_trusted_contacts BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Travel Budget & Expense Tracker
CREATE TABLE IF NOT EXISTS travel_budgets (
    user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    period TEXT NOT NULL DEFAULT 'monthly' CHECK (period IN ('weekly', 'monthly')),
    budget_inr DOUBLE PRECISION NOT NULL DEFAULT 2000 CHECK (budget_inr >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS travel_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
    category TEXT NOT NULL CHECK (category IN ('fuel', 'public_transit', 'toll', 'parking', 'other')),
    description TEXT NOT NULL,
    estimated_cost_inr DOUBLE PRECISION,
    actual_cost_inr DOUBLE PRECISION NOT NULL CHECK (actual_cost_inr >= 0),
    incurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_travel_expenses_user ON travel_expenses(user_id, incurred_at DESC);

-- 5. Idempotent Offline Sync Events
CREATE TABLE IF NOT EXISTS offline_sync_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    client_event_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'synced',
    result_id TEXT,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, client_event_id)
);

-- 6. Green Mobility Challenges
CREATE TABLE IF NOT EXISTS mobility_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    challenge_type TEXT NOT NULL CHECK (challenge_type IN ('walking_km', 'cycling_km', 'transit_trips', 'streak_days', 'co2_saved_kg')),
    target_value DOUBLE PRECISION NOT NULL CHECK (target_value > 0),
    reward_points INTEGER NOT NULL CHECK (reward_points > 0),
    duration_days INTEGER NOT NULL DEFAULT 7,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS challenge_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    challenge_id UUID NOT NULL REFERENCES mobility_challenges(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    reward_claimed_at TIMESTAMPTZ,
    UNIQUE (challenge_id, user_id)
);

-- 7. Row Level Security for new v1.1 tables
ALTER TABLE user_recent_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE journey_guardian_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE travel_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE travel_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE offline_sync_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE mobility_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_participants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "recent_searches_own" ON user_recent_searches
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "guardian_settings_own" ON journey_guardian_settings
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "travel_budgets_own" ON travel_budgets
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "travel_expenses_own" ON travel_expenses
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "offline_sync_own" ON offline_sync_events
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "challenges_read_active" ON mobility_challenges
    FOR SELECT USING (is_active = TRUE OR public.is_paathai_admin());

CREATE POLICY "challenge_participants_own" ON challenge_participants
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 8. Seed initial opt-in mobility challenges
INSERT INTO mobility_challenges (code, title, description, challenge_type, target_value, reward_points, duration_days, is_active)
VALUES
    ('weekly_walk_10km', 'Weekly 10 km Walker', 'Log 10 km of verified walking trips within 7 days.', 'walking_km', 10, 80, 7, TRUE),
    ('weekly_cycle_15km', 'Cycle Commuter 15 km', 'Complete 15 km of verified cycling trips in 7 days.', 'cycling_km', 15, 120, 7, TRUE),
    ('transit_5_rides', 'Public Transit Champion', 'Take 5 verified public transit trips this week.', 'transit_trips', 5, 100, 7, TRUE),
    ('co2_milestone_5kg', '5 kg Carbon Saver', 'Save an estimated 5 kg of CO2 compared to solo car travel.', 'co2_saved_kg', 5, 150, 30, TRUE)
ON CONFLICT (code) DO NOTHING;
