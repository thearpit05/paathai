import { create } from 'zustand';
import { RouteAlternative, SosIncident, TripRecord } from '@/types/api';

interface TripState {
  origin: { name: string; latitude: number; longitude: number } | null;
  destination: { name: string; latitude: number; longitude: number } | null;
  selectedRoute: RouteAlternative | null;
  activeTrip: TripRecord | null;
  lastCompletedSummary: {
    trip: TripRecord;
    points_balance: number;
    new_badges: string[];
  } | null;
  activeSos: SosIncident | null;
  setOrigin: (place: { name: string; latitude: number; longitude: number } | null) => void;
  setDestination: (place: { name: string; latitude: number; longitude: number } | null) => void;
  setSelectedRoute: (route: RouteAlternative | null) => void;
  setActiveTrip: (trip: TripRecord | null) => void;
  setLastCompletedSummary: (summary: TripState['lastCompletedSummary']) => void;
  setActiveSos: (sos: SosIncident | null) => void;
}

export const useTripStore = create<TripState>((set) => ({
  origin: null,
  destination: null,
  selectedRoute: null,
  activeTrip: null,
  lastCompletedSummary: null,
  activeSos: null,
  setOrigin: (origin) => set({ origin }),
  setDestination: (destination) => set({ destination }),
  setSelectedRoute: (selectedRoute) => set({ selectedRoute }),
  setActiveTrip: (activeTrip) => set({ activeTrip }),
  setLastCompletedSummary: (lastCompletedSummary) => set({ lastCompletedSummary }),
  setActiveSos: (activeSos) => set({ activeSos }),
}));
