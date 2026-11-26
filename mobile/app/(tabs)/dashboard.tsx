import React from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Card, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';

export default function DashboardScreen() {
  const router = useRouter();
  const overview = useQuery({ queryKey: ['analytics-overview'], queryFn: paathaiApi.getAnalyticsOverview });
  const weekly = useQuery({ queryKey: ['analytics-weekly'], queryFn: paathaiApi.getWeeklyAnalytics });
  const monthly = useQuery({ queryKey: ['analytics-monthly'], queryFn: paathaiApi.getMonthlyAnalytics });
  const badges = useQuery({ queryKey: ['badges'], queryFn: paathaiApi.getBadges });

  const o = overview.data;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Impact Dashboard</Text>
        <Text style={styles.subtitle}>Server-verified mobility & sustainability statistics</Text>

        {overview.isError ? (
          <ErrorBanner message="Unable to load analytics." onRetry={() => overview.refetch()} />
        ) : null}

        <View style={styles.grid}>
          <Card style={styles.metricCard}>
            <Text style={styles.metricValue}>{o?.completed_trips ?? 0}</Text>
            <Text style={styles.metricLabel}>Completed Trips</Text>
          </Card>
          <Card style={styles.metricCard}>
            <Text style={styles.metricValue}>{o?.total_distance_km ?? 0} km</Text>
            <Text style={styles.metricLabel}>Total Distance</Text>
          </Card>
          <Card style={styles.metricCard}>
            <Text style={[styles.metricValue, { color: colors.primaryGreen }]}>{o?.estimated_co2_saved_kg ?? 0} kg</Text>
            <Text style={styles.metricLabel}>Est. CO2 Saved</Text>
          </Card>
          <Card style={styles.metricCard}>
            <Text style={[styles.metricValue, { color: colors.navyBlue }]}>{o?.eco_points_balance ?? 0}</Text>
            <Text style={styles.metricLabel}>Eco Points</Text>
          </Card>
        </View>

        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Weekly vs Monthly Progress</Text>
          <Text style={styles.rowText}>
            Last 7 Days: {weekly.data?.completed_trips ?? 0} trips • {weekly.data?.total_distance_km ?? 0} km • ~{weekly.data?.estimated_co2_saved_kg ?? 0} kg CO2 saved
          </Text>
          <Text style={styles.rowText}>
            Last 30 Days: {monthly.data?.completed_trips ?? 0} trips • {monthly.data?.total_distance_km ?? 0} km • ~{monthly.data?.estimated_co2_saved_kg ?? 0} kg CO2 saved
          </Text>
          {o?.methodology_note ? <Text style={styles.note}>{o.methodology_note}</Text> : null}
        </Card>

        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Transportation Breakdown</Text>
          {!o || Object.keys(o.mode_breakdown).length === 0 ? (
            <Text style={styles.muted}>Complete a trip to view your modal breakdown.</Text>
          ) : (
            Object.entries(o.mode_breakdown).map(([mode, stats]) => (
              <View key={mode} style={styles.breakdownRow}>
                <Text style={styles.modeName}>{mode.replace('_', ' ').toUpperCase()}</Text>
                <Text style={styles.modeVal}>
                  {stats.trips} trips • {stats.distance_km} km • ~{stats.co2_saved_kg} kg saved
                </Text>
              </View>
            ))
          )}
        </Card>

        <Card style={styles.card}>
          <Text style={styles.cardTitle}>Achievement Badges</Text>
          {(badges.data || []).map((b) => (
            <View key={b.id} style={styles.badgeRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modeName}>{b.name}</Text>
                <Text style={styles.muted}>{b.description}</Text>
              </View>
              <StatusBadge label={b.earned ? 'Earned' : 'Locked'} tone={b.earned ? 'green' : 'neutral'} />
            </View>
          ))}
        </Card>

        <PrimaryButton label="Browse & Redeem Rewards" onPress={() => router.push('/rewards')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  title: { ...typography.h1, color: colors.primaryText, marginTop: 8 },
  subtitle: { ...typography.body, color: colors.secondaryText },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  metricCard: { width: '47.5%', alignItems: 'center', paddingVertical: spacing.lg },
  metricValue: { fontSize: 22, fontWeight: '800', color: colors.darkForestGreen },
  metricLabel: { ...typography.caption, color: colors.secondaryText, marginTop: 4 },
  card: { gap: spacing.sm },
  cardTitle: { ...typography.h3, color: colors.primaryText, marginBottom: 4 },
  rowText: { ...typography.body, color: colors.primaryText },
  note: { ...typography.caption, color: colors.secondaryText, marginTop: 6, fontStyle: 'italic' },
  breakdownRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  modeName: { fontSize: 13, fontWeight: '700', color: colors.primaryText },
  modeVal: { fontSize: 12, color: colors.secondaryText },
  muted: { ...typography.caption, color: colors.secondaryText },
});
