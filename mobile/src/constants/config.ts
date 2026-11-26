export const APP_CONFIG = {
  apiUrl: process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:5000/api/v1',
  demoMode: process.env.EXPO_PUBLIC_DEMO_MODE === 'true',
  appVersion: '1.0.0-beta.1',
  defaultRegion: {
    latitude: 12.9716,
    longitude: 77.5946,
    latitudeDelta: 0.06,
    longitudeDelta: 0.06,
  },
} as const;

export const TRANSPORT_MODE_LABELS: Record<string, string> = {
  walking: 'Walking',
  cycling: 'Cycling',
  public_transit: 'Public Transit',
  two_wheeler: 'Two-Wheeler',
  car: 'Car',
};

export const HAZARD_CATEGORY_LABELS: Record<string, string> = {
  accident: 'Road Accident',
  pothole: 'Pothole',
  construction: 'Construction',
  traffic_congestion: 'Traffic Congestion',
  poor_lighting: 'Poor Lighting',
  waterlogging: 'Waterlogging',
  unsafe_road: 'Unsafe Road',
  other: 'Other Disruption',
};
