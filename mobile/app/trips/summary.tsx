import React from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { useTripStore } from '@/store/tripStore';

export default function TripSummaryScreen() {
  const router = useRouter();
  const summary = useTripStore((s) => s.lastCompletedSummary);

  if (!summary) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.title}>No Recent Summary</Text>
          <PrimaryButton label="Go Home" onPress={() => router.replace('/(tabs)')} />
        </View>
      </SafeAreaView>
    );
  }

  const { trip, new_badges, points_balance } = summary;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.heroCard}>
          <StatusBadge label="TRIP VERIFIED" tone="green" />
          <Text style={styles.heroTitle}>+{trip.points_awarded} Eco Points</Text>
          <Text style={styles.heroSub}>Updated Balance: {points_balance} pts</Text>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Journey Details</Text>
          <Text style={styles.row}>Mode: {trip.transport_mode.replace('_', ' ')}</Text>
          <Text style={styles.row}>Validated Distance: {trip.actual_distance_km} km</Text>
          <Text style={styles.row}>Duration: {trip.actual_duration_min} min</Text>
          <Text style={styles.row}>Est. CO2 Emitted: {trip.estimated_co2_kg} kg</Text>
          <Text style={styles.row}>Est. CO2 Saved vs Car: {trip.estimated_co2_saved_kg} kg</Text>
          {trip.validation_notes ? <Text style={styles.note}>{trip.validation_notes}</Text> : null}
        </Card>

        {new_badges.length > 0 ? (
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>New Badges Unlocked!</Text>
            {new_badges.map((b) => (
              <Text key={b} style={styles.badge}>• {b}</Text>
            ))}
          </Card>
        ) : null}

        <PrimaryButton label="Back to Home" onPress={() => router.replace('/(tabs)')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  scroll: { padding: spacing.lg, gap: spacing.md },
  heroCard: { backgroundColor: colors.darkForestGreen, gap: 6 },
  heroTitle: { fontSize: 28, fontWeight: '800', color: colors.white },
  heroSub: { color: colors.secondaryGreen, fontSize: 14, fontWeight: '600' },
  card: { gap: 6 },
  title: { ...typography.h2, color: colors.primaryText, textAlign: 'center' },
  sectionTitle: { ...typography.h3, color: colors.primaryText, marginBottom: 4 },
  row: { ...typography.body, color: colors.primaryText },
  note: { ...typography.caption, color: colors.secondaryText, marginTop: 6 },
  badge: { fontSize: 14, fontWeight: '700', color: colors.primaryGreen },
});
