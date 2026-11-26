import { create } from 'zustand';
import { clearTokens, getAccessToken, saveTokens } from '@/services/apiClient';
import { paathaiApi } from '@/services/paathaiApi';
import { UserPreferences, UserPrivacy, UserProfile } from '@/types/api';

interface AuthState {
  isHydrated: boolean;
  isAuthenticated: boolean;
  user: UserProfile | null;
  preferences: UserPreferences | null;
  privacy: UserPrivacy | null;
  onboardingSeen: boolean;
  hydrate: () => Promise<void>;
  setSession: (user: UserProfile, accessToken: string, refreshToken: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  setOnboardingSeen: () => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  isHydrated: false,
  isAuthenticated: false,
  user: null,
  preferences: null,
  privacy: null,
  onboardingSeen: false,

  hydrate: async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        set({ isHydrated: true, isAuthenticated: false, user: null });
        return;
      }
      const data = await paathaiApi.getMe();
      set({
        isHydrated: true,
        isAuthenticated: true,
        user: data.profile,
        preferences: data.preferences,
        privacy: data.privacy,
      });
    } catch {
      await clearTokens();
      set({ isHydrated: true, isAuthenticated: false, user: null });
    }
  },

  setSession: async (user, accessToken, refreshToken) => {
    await saveTokens(accessToken, refreshToken);
    set({ isAuthenticated: true, user });
    try {
      const data = await paathaiApi.getMe();
      set({ user: data.profile, preferences: data.preferences, privacy: data.privacy });
    } catch {
      // Initial user object already set
    }
  },

  refreshProfile: async () => {
    const data = await paathaiApi.getMe();
    set({ user: data.profile, preferences: data.preferences, privacy: data.privacy });
  },

  setOnboardingSeen: () => set({ onboardingSeen: true }),

  logout: async () => {
    try {
      await paathaiApi.logout();
    } catch {
      // Ignore network errors on logout
    }
    await clearTokens();
    set({ isAuthenticated: false, user: null, preferences: null, privacy: null });
  },
}));
