import { Stack } from 'expo-router';
import { colors } from '@/design-system/tokens';

export default function SafetyLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.white },
        headerTintColor: colors.primaryText,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="contacts" options={{ title: 'Trusted Contacts' }} />
      <Stack.Screen name="sos" options={{ title: 'Safety & SOS' }} />
      <Stack.Screen name="places" options={{ title: 'Nearby Safe Places' }} />
      <Stack.Screen name="guardian" options={{ title: 'Journey Guardian' }} />
      <Stack.Screen name="offline" options={{ title: 'Offline Emergency & Sync' }} />
    </Stack>
  );
}
