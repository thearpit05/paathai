import React, { useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Card, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';

export default function PermissionsScreen() {
  const router = useRouter();
  const [locationGranted, setLocationGranted] = useState(false);
  const [notifGranted, setNotifGranted] = useState(false);
  const [busy, setBusy] = useState(false);

  const requestLocation = async () => {
    setBusy(true);
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      setLocationGranted(fg.status === 'granted');
      if (fg.status === 'granted') {
        await paathaiApi.updatePrivacy({ background_location_consent: false }).catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  };

  const requestNotifications = async () => {
    setBusy(true);
    try {
      const res = await Notifications.requestPermissionsAsync();
      setNotifGranted(res.status === 'granted');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Permissions & Transparency</Text>
        <Text style={styles.subtitle}>
          PAATHAI only collects location while you actively plan routes, track trips, or trigger SOS.
        </Text>

        <Card style={styles.card}>
          <StatusBadge label={locationGranted ? 'Granted' : 'Recommended'} tone={locationGranted ? 'green' : 'yellow'} />
          <Text style={styles.cardTitle}>Foreground Location</Text>
          <Text style={styles.cardBody}>
            Used to center maps on your position, find nearby hazard reports, and validate completed eco trips.
          </Text>
          <PrimaryButton
            label={locationGranted ? 'Location Enabled' : 'Allow Location Access'}
            onPress={requestLocation}
            disabled={busy || locationGranted}
          />
        </Card>

        <Card style={styles.card}>
          <StatusBadge label={notifGranted ? 'Granted' : 'Optional'} tone={notifGranted ? 'green' : 'blue'} />
          <Text style={styles.cardTitle}>Safety & Trip Notifications</Text>
          <Text style={styles.cardBody}>
            Used for journey-sharing updates, community report verification, and SOS incident alerts.
          </Text>
          <PrimaryButton
            label={notifGranted ? 'Notifications Enabled' : 'Enable Notifications'}
            variant="secondary"
            onPress={requestNotifications}
            disabled={busy || notifGranted}
          />
        </Card>

        <PrimaryButton label="Continue to PAATHAI" onPress={() => router.replace('/(tabs)')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.xl, gap: spacing.lg, paddingTop: 36 },
  title: { ...typography.h1, color: colors.primaryText },
  subtitle: { ...typography.body, color: colors.secondaryText, lineHeight: 20 },
  card: { gap: spacing.sm },
  cardTitle: { ...typography.h3, color: colors.primaryText, marginTop: 4 },
  cardBody: { ...typography.body, color: colors.secondaryText, marginBottom: spacing.sm },
});
