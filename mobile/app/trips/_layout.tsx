import { Stack } from 'expo-router';
import { colors } from '@/design-system/tokens';

export default function TripsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.white },
        headerTintColor: colors.primaryText,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="plan" options={{ title: 'Plan Your Trip' }} />
      <Stack.Screen name="preferences" options={{ title: 'Transport Preferences' }} />
      <Stack.Screen name="results" options={{ title: 'Route Alternatives' }} />
      <Stack.Screen name="tracking" options={{ title: 'Live Ride Tracking' }} />
      <Stack.Screen name="summary" options={{ title: 'Trip Summary' }} />
      <Stack.Screen name="saved-routes" options={{ title: 'Saved Routes' }} />
    </Stack>
  );
}
