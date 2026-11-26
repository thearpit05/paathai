import { apiRequest } from './apiClient';
import {
  GeocodedPlace,
  HazardReport,
  LeaderboardEntry,
  RewardItem,
  RouteAlternative,
  SosIncident,
  TransportMode,
  TripRecord,
  TrustedContact,
  UserPreferences,
  UserPrivacy,
  UserProfile,
} from '@/types/api';

export const paathaiApi = {
  // Auth
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    home_city: string;
    dpdp_consent: boolean;
  }) =>
    apiRequest<{ user: UserProfile; access_token: string; refresh_token: string }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(payload), skipAuth: true }
    ),

  login: (payload: { email: string; password: string }) =>
    apiRequest<{ user: UserProfile; access_token: string; refresh_token: string }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(payload), skipAuth: true }
    ),

  verifyEmail: () =>
    apiRequest<{ user: UserProfile }>('/auth/verify-email', { method: 'POST' }),

  forgotPassword: (email: string) =>
    apiRequest<{ dispatched: boolean; note: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
      skipAuth: true,
    }),

  logout: () => apiRequest<{ logged_out: boolean }>('/auth/logout', { method: 'POST' }),

  // User
  getMe: () =>
    apiRequest<{ profile: UserProfile; preferences: UserPreferences; privacy: UserPrivacy }>(
      '/users/me'
    ),

  updateProfile: (payload: Partial<Pick<UserProfile, 'full_name' | 'display_name' | 'phone_number' | 'home_city'>>) =>
    apiRequest<{ profile: UserProfile }>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updatePreferences: (payload: Partial<UserPreferences>) =>
    apiRequest<UserPreferences>('/users/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updatePrivacy: (payload: Partial<UserPrivacy>) =>
    apiRequest<UserPrivacy>('/users/privacy', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  requestAccountDeletion: () =>
    apiRequest<{ account_status: string }>('/users/me/delete-request', { method: 'POST' }),

  getSavedLocations: () =>
    apiRequest<{ id: string; label: string; address: string; latitude: number; longitude: number; category: string }[]>(
      '/users/saved-locations'
    ),

  createSavedLocation: (payload: { label: string; address: string; latitude: number; longitude: number; category: string }) =>
    apiRequest('/users/saved-locations', { method: 'POST', body: JSON.stringify(payload) }),

  getSavedRoutes: () =>
    apiRequest<
      {
        id: string;
        title: string;
        origin_name: string;
        origin_lat: number;
        origin_lng: number;
        dest_name: string;
        dest_lat: number;
        dest_lng: number;
        transport_mode: TransportMode;
      }[]
    >('/users/saved-routes'),

  createSavedRoute: (payload: {
    title: string;
    origin_name: string;
    origin_lat: number;
    origin_lng: number;
    dest_name: string;
    dest_lat: number;
    dest_lng: number;
    transport_mode: TransportMode;
  }) => apiRequest('/users/saved-routes', { method: 'POST', body: JSON.stringify(payload) }),

  // Routing & Geocoding
  geocode: (query: string) =>
    apiRequest<GeocodedPlace[]>(`/routes/geocode?q=${encodeURIComponent(query)}&limit=5`),

  searchRoutes: (payload: {
    origin_lat: number;
    origin_lng: number;
    dest_lat: number;
    dest_lng: number;
    modes: TransportMode[];
  }) =>
    apiRequest<{ alternatives: RouteAlternative[]; warnings: { mode: string; reason: string }[] }>(
      '/routes/alternatives',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  // Trips
  listTrips: () => apiRequest<TripRecord[]>('/trips'),

  startTrip: (payload: {
    transport_mode: TransportMode;
    origin_name: string;
    origin_lat: number;
    origin_lng: number;
    dest_name: string;
    dest_lat: number;
    dest_lng: number;
    planned_distance_km: number;
    planned_duration_min: number;
    safety_score_snapshot?: number | null;
  }) => apiRequest<TripRecord>('/trips/start', { method: 'POST', body: JSON.stringify(payload) }),

  uploadTripLocations: (
    tripId: string,
    locations: { latitude: number; longitude: number; accuracy_m?: number; speed_mps?: number }[]
  ) =>
    apiRequest<{ accepted_points: number; actual_distance_km: number; alerts: string[] }>(
      `/trips/${tripId}/locations`,
      { method: 'POST', body: JSON.stringify({ locations }) }
    ),

  completeTrip: (tripId: string, end?: { end_lat: number; end_lng: number }) =>
    apiRequest<{ trip: TripRecord; points_balance: number; new_badges: string[] }>(
      `/trips/${tripId}/complete`,
      { method: 'POST', body: JSON.stringify(end || {}) }
    ),

  // Safety & SOS
  listContacts: () => apiRequest<TrustedContact[]>('/safety/contacts'),

  addContact: (payload: Omit<TrustedContact, 'id' | 'verification_status'>) =>
    apiRequest<TrustedContact>('/safety/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteContact: (id: string) =>
    apiRequest(`/safety/contacts/${id}`, { method: 'DELETE' }),

  shareJourney: (tripId: string) =>
    apiRequest<{ id: string; share_token: string; expires_at: string }>('/safety/journeys', {
      method: 'POST',
      body: JSON.stringify({ trip_id: tripId }),
    }),

  triggerSos: (payload: { latitude: number; longitude: number; trip_id?: string | null; notes?: string }) =>
    apiRequest<SosIncident>('/sos', { method: 'POST', body: JSON.stringify(payload) }),

  cancelSos: (incidentId: string) =>
    apiRequest<SosIncident>(`/sos/${incidentId}/cancel`, { method: 'POST' }),

  resolveSos: (incidentId: string) =>
    apiRequest<SosIncident>(`/sos/${incidentId}/resolve`, { method: 'POST' }),

  // Crowd Hazards
  listReports: (lat?: number, lng?: number) => {
    const qs = lat !== undefined && lng !== undefined ? `?lat=${lat}&lng=${lng}&radius_km=15` : '';
    return apiRequest<HazardReport[]>(`/reports/nearby${qs}`);
  },

  submitReport: (payload: {
    category: string;
    severity: 'low' | 'medium' | 'high';
    description: string;
    latitude: number;
    longitude: number;
    imageUri?: string;
  }) => {
    if (payload.imageUri) {
      const form = new FormData();
      form.append('category', payload.category);
      form.append('severity', payload.severity);
      form.append('description', payload.description);
      form.append('latitude', String(payload.latitude));
      form.append('longitude', String(payload.longitude));
      form.append('image', {
        uri: payload.imageUri,
        name: 'hazard.jpg',
        type: 'image/jpeg',
      } as unknown as Blob);
      return apiRequest<HazardReport>('/reports', { method: 'POST', body: form });
    }
    return apiRequest<HazardReport>('/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  voteReport: (reportId: string, voteType: 'confirm' | 'dispute') =>
    apiRequest<HazardReport>(`/reports/${reportId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ vote_type: voteType }),
    }),

  // Rewards, Leaderboard & Analytics
  listRewards: () => apiRequest<RewardItem[]>('/rewards'),

  getPointsBalance: () =>
    apiRequest<{
      points_balance: number;
      transactions: { id: string; transaction_type: string; points: number; description: string; created_at: string }[];
    }>('/rewards/balance'),

  redeemReward: (rewardId: string, idempotencyKey: string) =>
    apiRequest<{ id: string; voucher_code: string; points_balance: number }>('/rewards/redeem', {
      method: 'POST',
      body: JSON.stringify({ reward_id: rewardId, idempotency_key: idempotencyKey }),
    }),

  getRedemptionHistory: () =>
    apiRequest<{ id: string; reward_title: string; points_spent: number; voucher_code: string; status: string; created_at: string }[]>(
      '/rewards/history'
    ),

  getBadges: () =>
    apiRequest<{ id: string; name: string; description: string; earned: boolean }[]>('/rewards/badges'),

  getLeaderboard: (period: 'weekly' | 'monthly' | 'all_time') =>
    apiRequest<{ period: string; entries: LeaderboardEntry[]; current_user_opted_in: boolean }>(
      `/leaderboard?period=${period}`
    ),

  getAnalyticsOverview: () =>
    apiRequest<{
      completed_trips: number;
      total_distance_km: number;
      estimated_co2_saved_kg: number;
      estimated_co2_emitted_kg: number;
      eco_points_balance: number;
      reports_submitted: number;
      reports_verified: number;
      mode_breakdown: Record<string, { trips: number; distance_km: number; co2_saved_kg: number }>;
      methodology_note: string;
    }>('/analytics/overview'),

  getWeeklyAnalytics: () =>
    apiRequest<{ completed_trips: number; total_distance_km: number; estimated_co2_saved_kg: number }>('/analytics/weekly'),

  getMonthlyAnalytics: () =>
    apiRequest<{ completed_trips: number; total_distance_km: number; estimated_co2_saved_kg: number }>('/analytics/monthly'),

  listNotifications: () =>
    apiRequest<{ id: string; category: string; title: string; body: string; is_read: boolean; created_at: string }[]>(
      '/notifications'
    ),
};
