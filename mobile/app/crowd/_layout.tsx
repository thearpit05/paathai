import { Stack } from 'expo-router';
import { colors } from '@/design-system/tokens';

export default function CrowdLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.white },
        headerTintColor: colors.primaryText,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Crowd Insights' }} />
    </Stack>
  );
}
