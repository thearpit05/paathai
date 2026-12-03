export type Tab = 'overview' | 'reports' | 'users' | 'rewards' | 'sos' | 'audit';

export type AdminRoleType = 'moderator' | 'admin' | 'super_admin' | 'user';

export interface AdminUserSession {
  id: string;
  email: string;
  full_name: string;
  display_name?: string;
  role: AdminRoleType;
}

export interface AnalyticsData {
  total_users: number;
  active_users: number;
  total_trips: number;
  completed_trips: number;
  total_reports: number;
  pending_reports: number;
  verified_reports: number;
  ai_assisted_reports?: number;
  active_sos_incidents: number;
  total_points_awarded: number;
  rewards_redeemed: number;
  total_co2_saved_kg?: number;
  mode_breakdown?: Record<string, number>;
  hazard_categories?: Record<string, number>;
  sos_by_status?: Record<string, number>;
  service_health: string;
}

export interface AdminReport {
  id: string;
  reporter_id: string;
  category: string;
  severity: string;
  description: string;
  latitude: number;
  longitude: number;
  verification_status: 'pending' | 'under_review' | 'verified' | 'rejected' | 'expired' | string;
  confirmations_count: number;
  disputes_count: number;
  ai_suggested_category?: string | null;
  ai_confidence?: number | null;
  ai_user_confirmed?: boolean;
  created_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  display_name?: string;
  home_city?: string;
  account_status: 'active' | 'suspended' | string;
  email_verified: boolean;
  points_balance: number;
  created_at: string;
}

export interface AdminReward {
  id: string;
  title: string;
  category: string;
  partner_name: string;
  description: string;
  points_cost: number;
  stock_remaining: number | null;
  is_active: boolean;
}

export interface SosIncident {
  id: string;
  user_id: string;
  status: 'created' | 'notification_pending' | 'notification_sent' | 'acknowledged' | 'resolved' | string;
  latitude: number;
  longitude: number;
  trigger_source?: string;
  notes?: string | null;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  reason: string;
  metadata?: Record<string, unknown> | null;
  created_at: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}
