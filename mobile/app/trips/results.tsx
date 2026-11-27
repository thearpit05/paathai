import React, { useMemo, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { PaathaiMap } from '@/components/PaathaiMap';
import { Card, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { TRANSPORT_MODE_LABELS } from '@/constants/config';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { cacheLastRoute } from '@/services/offlineStore';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';
import { useTripStore } from '@/store/tripStore';
import { RouteAlternative } from '@/types/api';

type CategoryFilter = 'all' | 'fastest' | 'safest' | 'cheapest' | 'greenest' | 'balanced';

const CATEGORY_LABELS: Record<CategoryFilter, string> = {
  all: 'All Routes',
  fastest: 'Fastest',
  safest: 'Safest',
  cheapest: 'Cheapest',
  greenest: 'Greenest',
  balanced: 'Balanced',
};

export default function RouteResultsScreen() {
  const router = useRouter();
  const preferences = useAuthStore((s) => s.preferences);
  const { origin, destination, setSelectedRoute, setActiveTrip } = useTripStore();
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['route-alternatives', origin?.latitude, origin?.longitude, destination?.latitude, destination?.longitude, preferences?.preferred_modes],
    enabled: Boolean(origin && destination),
    queryFn: () =>
      paathaiApi.searchRoutes({
        origin_lat: origin!.latitude,
        origin_lng: origin!.longitude,
        dest_lat: destination!.latitude,
        dest_lng: destination!.longitude,
        modes: preferences?.preferred_modes || ['walking', 'cycling', 'public_transit'],
      }),
  });

  const alts = query.data?.alternatives || [];
  const filteredAlts = useMemo(() => {
    if (filter === 'all') return alts;
    return alts.filter((a) => (a.recommended_categories || []).includes(filter));
  }, [alts, filter]);

  const previewAlt = filteredAlts.find((a) => a.id === selectedId) || filteredAlts[0] || alts[0];

  const handleStartTrip = async (alt: RouteAlternative) => {
    if (!origin || !destination) return;
    setStartingId(alt.id);
    setStartError(null);
    try {
      await cacheLastRoute(alt, origin.name, destination.name);
      const trip = await paathaiApi.startTrip({
        transport_mode: alt.transport_mode,
        origin_name: origin.name,
        origin_lat: origin.latitude,
        origin_lng: origin.longitude,
        dest_name: destination.name,
        dest_lat: destination.latitude,
        dest_lng: destination.longitude,
        planned_distance_km: alt.distance_km,
        planned_duration_min: alt.duration_min,
        safety_score_snapshot: alt.safety.safety_score,
      });
      setSelectedRoute(alt);
      setActiveTrip(trip);
      router.replace('/trips/tracking');
    } catch (err: unknown) {
      setStartError(err instanceof Error ? err.message : 'Unable to start trip');
    } finally {
      setStartingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {origin && destination ? (
          <View style={styles.mapContainer}>
            <PaathaiMap
              center={{ latitude: origin.latitude, longitude: origin.longitude }}
              markers={[
                { id: 'origin', latitude: origin.latitude, longitude: origin.longitude, title: 'Origin', color: colors.navyBlue },
                { id: 'dest', latitude: destination.latitude, longitude: destination.longitude, title: 'Destination', color: colors.primaryGreen },
              ]}
              polyline={previewAlt ? previewAlt.geometry : []}
              polylineColor={colors.primaryGreen}
            />
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {(Object.keys(CATEGORY_LABELS) as CategoryFilter[]).map((key) => (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              style={[styles.filterChip, filter === key && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, filter === key && styles.filterTextActive]}>
                {CATEGORY_LABELS[key]}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {alts.length > 1 ? (
          <Card style={styles.compareCard}>
            <Text style={styles.compareTitle}>Side-by-Side Comparison</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {alts.map((a) => (
                  <Pressable key={a.id} onPress={() => setSelectedId(a.id)} style={styles.compareCol}>
                    <Text style={styles.colMode}>{TRANSPORT_MODE_LABELS[a.transport_mode] || a.transport_mode}</Text>
                    <Text style={styles.colStat}>{a.duration_min} min • {a.distance_km} km</Text>
                    <Text style={styles.colStat}>Safety: {a.safety.safety_score ?? '--'}/100</Text>
                    <Text style={styles.colStat}>
                      Cost: {a.cost_estimate?.estimated_inr !== null && a.cost_estimate?.estimated_inr !== undefined ? `~INR ${a.cost_estimate.estimated_inr}` : 'N/A'}
                    </Text>
                    <Text style={styles.colGreen}>-{a.environmental_impact.estimated_co2_saved_kg} kg CO2</Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </Card>
        ) : null}

        {query.isLoading ? <Text style={styles.loading}>Calculating routes from OpenStreetMap / OSRM...</Text> : null}
        {query.isError ? (
          <ErrorBanner
            message={query.error instanceof Error ? query.error.message : 'Route planning temporarily unavailable.'}
            onRetry={() => query.refetch()}
          />
        ) : null}
        {startError ? <ErrorBanner message={startError} /> : null}

        {filteredAlts.map((alt) => (
          <Card key={alt.id} style={styles.card}>
            <View style={styles.badgeWrap}>
              {(alt.recommended_categories || []).map((cat) => (
                <StatusBadge key={cat} label={cat.toUpperCase()} tone={cat === 'safest' || cat === 'greenest' ? 'green' : 'blue'} />
              ))}
            </View>
            <View style={styles.cardHead}>
              <Text style={styles.modeTitle}>{TRANSPORT_MODE_LABELS[alt.transport_mode] || alt.transport_mode}</Text>
              <StatusBadge
                label={`Safety ${alt.safety.safety_score ?? '--'}/100 (${alt.safety.data_confidence})`}
                tone={(alt.safety.safety_score ?? 0) >= 75 ? 'green' : 'yellow'}
              />
            </View>
            <Text style={styles.metrics}>
              {alt.distance_km} km • ~{alt.duration_min} min • CO2: {alt.environmental_impact.estimated_co2_kg} kg (Saved: {alt.environmental_impact.estimated_co2_saved_kg} kg)
            </Text>
            {alt.cost_estimate ? (
              <Text style={styles.costText}>
                {alt.cost_estimate.estimated_inr !== null
                  ? `Est. Cost: INR ${alt.cost_estimate.estimated_inr} (${alt.cost_estimate.note})`
                  : alt.cost_estimate.note}
              </Text>
            ) : null}
            {alt.accessibility && alt.accessibility.status !== 'not_requested' ? (
              <Text style={styles.accessNote}>{alt.accessibility.message}</Text>
            ) : null}
            <Text style={styles.summary}>{alt.summary} ({alt.provider})</Text>
            {(alt.route_warnings || []).map((w, i) => (
              <Text key={`w-${i}`} style={styles.warningText}>! {w}</Text>
            ))}
            {alt.safety.factors.map((f, i) => (
              <Text key={i} style={styles.factor}>• {f}</Text>
            ))}
            <Text style={styles.disclaimer}>{alt.safety.disclaimer}</Text>
            <View style={styles.btnRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="Preview on Map" variant="outline" onPress={() => setSelectedId(alt.id)} />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="Start Trip" onPress={() => handleStartTrip(alt)} loading={startingId === alt.id} />
              </View>
            </View>
          </Card>
        ))}

        {!query.isLoading && !query.isError && filteredAlts.length === 0 ? (
          <ErrorBanner message="No routes match the selected category filter." />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  mapContainer: { height: 210, borderRadius: radii.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  filterRow: { gap: 8, paddingVertical: 4 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  filterChipActive: { backgroundColor: colors.darkForestGreen, borderColor: colors.darkForestGreen },
  filterText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
  filterTextActive: { color: colors.white },
  compareCard: { gap: spacing.sm },
  compareTitle: { ...typography.h3, color: colors.primaryText },
  compareCol: { width: 150, padding: 10, borderRadius: radii.md, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, gap: 2 },
  colMode: { fontSize: 13, fontWeight: '800', color: colors.darkForestGreen },
  colStat: { fontSize: 12, color: colors.primaryText },
  colGreen: { fontSize: 12, fontWeight: '700', color: colors.primaryGreen },
  loading: { ...typography.body, color: colors.secondaryText, textAlign: 'center', marginVertical: 16 },
  card: { gap: spacing.xs },
  badgeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  modeTitle: { ...typography.h2, color: colors.primaryText },
  metrics: { fontSize: 13, fontWeight: '700', color: colors.darkForestGreen },
  costText: { fontSize: 12, color: colors.navyBlue, fontWeight: '600' },
  accessNote: { fontSize: 12, color: colors.warning, backgroundColor: colors.softYellow, padding: 6, borderRadius: 6 },
  warningText: { fontSize: 12, color: colors.danger, fontWeight: '600' },
  summary: { ...typography.caption, color: colors.secondaryText },
  factor: { ...typography.caption, color: colors.primaryText },
  disclaimer: { fontSize: 11, color: colors.secondaryText, fontStyle: 'italic', marginVertical: 6 },
  btnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
});
