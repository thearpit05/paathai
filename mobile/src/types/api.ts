export type TransportMode =
  | 'walking'
  | 'cycling'
  | 'public_transit'
  | 'two_wheeler'
  | 'car';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  display_name: string;
  phone_number?: string | null;
  avatar_url?: string | null;
  home_city: string;
  account_status: 'active' | 'suspended' | 'deleted';
  email_verified: boolean;
  points_balance: number;
  role: string;
  created_at: string;
}

export interface UserPreferences {
  preferred_modes: TransportMode[];
  prioritize_safety: boolean;
  prioritize_low_carbon: boolean;
  avoid_poor_lighting: boolean;
  distance_unit: 'km' | 'mi';
}

export interface UserPrivacy {
  leaderboard_opt_in: boolean;
  share_anonymized_metrics: boolean;
  background_location_consent: boolean;
  dpdp_consent_version: string;
  deletion_requested_at?: string | null;
}

export interface GeocodedPlace {
  display_name: string;
  latitude: number;
  longitude: number;
  place_type?: string | null;
  provider: string;
}

export interface RouteAlternative {
  id: string;
  transport_mode: TransportMode;
  distance_km: number;
  duration_min: number;
  geometry: [number, number][];
  provider: string;
  summary: string;
  environmental_impact: {
    distance_km: number;
    estimated_co2_kg: number;
    baseline_car_co2_kg: number;
    estimated_co2_saved_kg: number;
    is_estimate: boolean;
    factor_version: string;
    factor_source: string;
    reference_date: string;
    calculation_method: string;
    unit: string;
  };
  safety: {
    safety_score: number | null;
    risk_category: string;
    data_confidence: 'none' | 'low' | 'medium' | 'high';
    factors: string[];
    nearby_verified_incidents: number;
    nearby_unverified_reports: number;
    disclaimer: string;
    last_updated: string;
  };
}

export interface TripRecord {
  id: string;
  transport_mode: TransportMode;
  status: 'active' | 'paused' | 'completed' | 'cancelled' | 'rejected';
  origin_name?: string | null;
  origin_lat: number;
  origin_lng: number;
  dest_name?: string | null;
  dest_lat: number;
  dest_lng: number;
  planned_distance_km: number;
  actual_distance_km: number;
  planned_duration_min: number;
  actual_duration_min: number;
  safety_score_snapshot?: number | null;
  estimated_co2_kg: number;
  estimated_co2_saved_kg: number;
  points_awarded: number;
  validation_notes?: string | null;
  started_at: string;
  completed_at?: string | null;
}

export interface TrustedContact {
  id: string;
  name: string;
  phone_number: string;
  email?: string | null;
  relationship: string;
  is_primary: boolean;
  notify_on_sos: boolean;
  notify_on_journey_start: boolean;
  verification_status: string;
}

export interface SosIncident {
  id: string;
  status:
    | 'created'
    | 'notification_pending'
    | 'notification_sent'
    | 'acknowledged'
    | 'resolved'
    | 'cancelled';
  latitude: number;
  longitude: number;
  trip_id?: string | null;
  share_token: string;
  notes?: string | null;
  created_at: string;
  notifications: {
    id: string;
    recipient_label: string;
    channel: string;
    delivery_status: string;
    error_detail?: string | null;
  }[];
  emergency_services_notice: string;
}

export interface HazardReport {
  id: string;
  reporter_id: string;
  category:
    | 'accident'
    | 'pothole'
    | 'construction'
    | 'traffic_congestion'
    | 'poor_lighting'
    | 'waterlogging'
    | 'unsafe_road'
    | 'other';
  severity: 'low' | 'medium' | 'high';
  description: string;
  latitude: number;
  longitude: number;
  verification_status: 'pending' | 'under_review' | 'verified' | 'rejected' | 'expired';
  is_verified: boolean;
  confirmations_count: number;
  disputes_count: number;
  expires_at: string;
  created_at: string;
}

export interface RewardItem {
  id: string;
  title: string;
  category: string;
  partner_name: string;
  description: string;
  points_cost: number;
  stock_remaining?: number | null;
  terms?: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  user_id: string;
  display_name: string;
  avatar_url?: string | null;
  eco_points: number;
  badge_count: number;
  is_current_user: boolean;
}
