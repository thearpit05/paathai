-- PAATHAI Row Level Security (RLS) Policies
-- Migration: 0002_rls_policies.sql

-- Helper function: checks whether current authenticated user holds an admin/moderator role
CREATE OR REPLACE FUNCTION public.is_paathai_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.admin_roles
        WHERE user_id = auth.uid()
          AND role IN ('moderator', 'admin', 'super_admin')
    );
$$;

-- Enable RLS across all sensitive tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_privacy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE trusted_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE sos_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE sos_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE journey_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE journey_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE hazard_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE hazard_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE hazard_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE environmental_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE point_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE reward_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE moderation_actions ENABLE ROW LEVEL SECURITY;

-- Profiles: users can view/update own non-privileged profile; admins can read all
CREATE POLICY "profiles_select_own" ON profiles
    FOR SELECT USING (auth.uid() = id OR public.is_paathai_admin());

CREATE POLICY "profiles_update_own" ON profiles
    FOR UPDATE USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id
        -- Prevent client-side points tampering via direct Supabase client updates
        AND points_balance = (SELECT p.points_balance FROM profiles p WHERE p.id = auth.uid())
    );

-- Own-record policies for private tables
CREATE POLICY "prefs_own" ON user_preferences
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "privacy_own" ON user_privacy_settings
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "contacts_own" ON trusted_contacts
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "devices_own" ON user_devices
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "saved_locations_own" ON saved_locations
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "saved_routes_own" ON saved_routes
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "trips_select_own" ON trips
    FOR SELECT USING (auth.uid() = user_id OR public.is_paathai_admin());

CREATE POLICY "trips_insert_own" ON trips
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "trip_locations_own" ON trip_locations
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_id AND t.user_id = auth.uid())
    );

CREATE POLICY "trip_events_own" ON trip_events
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_id AND t.user_id = auth.uid())
    );

-- SOS: strictly owner + admins only
CREATE POLICY "sos_select_own_or_admin" ON sos_incidents
    FOR SELECT USING (auth.uid() = user_id OR public.is_paathai_admin());

CREATE POLICY "sos_insert_own" ON sos_incidents
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "sos_notifications_select_own" ON sos_notifications
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM sos_incidents s WHERE s.id = incident_id AND (s.user_id = auth.uid() OR public.is_paathai_admin()))
    );

CREATE POLICY "journey_shares_own" ON journey_shares
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "journey_alerts_own" ON journey_alerts
    FOR SELECT USING (auth.uid() = user_id OR public.is_paathai_admin());

-- Community Hazard Reports:
-- Public authenticated users can read active reports (pending/under_review/verified) or own reports
CREATE POLICY "hazard_reports_read_public" ON hazard_reports
    FOR SELECT USING (
        verification_status IN ('pending', 'under_review', 'verified')
        OR auth.uid() = reporter_id
        OR public.is_paathai_admin()
    );

CREATE POLICY "hazard_reports_insert_own" ON hazard_reports
    FOR INSERT WITH CHECK (
        auth.uid() = reporter_id
        AND verification_status = 'pending'
    );

CREATE POLICY "hazard_images_read" ON hazard_images
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM hazard_reports h
            WHERE h.id = report_id
              AND (h.verification_status IN ('pending', 'under_review', 'verified') OR h.reporter_id = auth.uid() OR public.is_paathai_admin())
        )
    );

CREATE POLICY "hazard_verifications_read" ON hazard_verifications
    FOR SELECT USING (TRUE);

CREATE POLICY "report_votes_own" ON report_votes
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Environmental metrics & points ledger: read-only to owner (written exclusively by backend service role)
CREATE POLICY "env_metrics_select_own" ON environmental_metrics
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "point_tx_select_own" ON point_transactions
    FOR SELECT USING (auth.uid() = user_id OR public.is_paathai_admin());

-- Rewards catalogue: readable by authenticated users; modifications only via service role / admins
CREATE POLICY "rewards_select_active" ON rewards
    FOR SELECT USING (is_active = TRUE OR public.is_paathai_admin());

CREATE POLICY "redemptions_select_own" ON reward_redemptions
    FOR SELECT USING (auth.uid() = user_id OR public.is_paathai_admin());

CREATE POLICY "user_badges_select_own" ON user_badges
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "notifications_own" ON notifications
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "notification_prefs_own" ON notification_preferences
    FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Admin-only tables
CREATE POLICY "admin_roles_admin_read" ON admin_roles
    FOR SELECT USING (auth.uid() = user_id OR public.is_paathai_admin());

CREATE POLICY "audit_logs_admin_read" ON audit_logs
    FOR SELECT USING (public.is_paathai_admin());

CREATE POLICY "moderation_actions_admin_read" ON moderation_actions
    FOR SELECT USING (public.is_paathai_admin());

-- Opt-in public leaderboard view (never exposes emails, phones, or private trips)
CREATE OR REPLACE VIEW public.public_leaderboard_view AS
SELECT
    p.id AS user_id,
    p.display_name,
    p.avatar_url,
    p.points_balance
FROM profiles p
JOIN user_privacy_settings ups ON ups.user_id = p.id
WHERE p.account_status = 'active'
  AND ups.leaderboard_opt_in = TRUE;
