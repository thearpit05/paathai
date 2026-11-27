import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { colors } from '@/design-system/tokens';
import { useAuthStore } from '@/store/authStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 20000 },
  },
});

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isHydrated, isAuthenticated } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isHydrated) return;
    const segList = segments as string[];
    const inAuthGroup = segList[0] === '(auth)';
    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/splash');
    } else if (isAuthenticated && inAuthGroup && segList[1] !== 'permissions' && segList[1] !== 'verify-email') {
      router.replace('/(tabs)');
    }
  }, [isHydrated, isAuthenticated, segments, router]);

  if (!isHydrated) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.darkForestGreen }}>
        <ActivityIndicator size="large" color={colors.primaryGreen} />
      </View>
    );
  }
  return <>{children}</>;
}

export default function RootLayout() {
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      <AuthGuard>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="trips" />
          <Stack.Screen name="safety" />
          <Stack.Screen name="crowd" />
          <Stack.Screen name="rewards" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="assistant" />
          <Stack.Screen name="budget" />
        </Stack>
      </AuthGuard>
    </QueryClientProvider>
  );
}
