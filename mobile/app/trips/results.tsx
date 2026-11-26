import React, { useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { Card, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { APP_CONFIG, TRANSPORT_MODE_LABELS } from '@/constants/config';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';
import { useTripStore } from '@/store/tripStore';
import { RouteAlternative } from '@/types/api';

export default function RouteResultsScreen() {
  const router = useRouter();
  const preferences = useAuthStore((s) => s.preferences);
  const { origin, destination, setSelectedRoute, setActiveTrip } = useTripStore();
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['route-alternatives', origin?.latitude, origin?.longitude, destination?.latitude, destination?.longitude],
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
  const firstAlt = alts[0];

  const handleStartTrip = async (alt: RouteAlternative) => {
    if (!origin || !destination) return;
    setStartingId(alt.id);
    setStartError(null);
    try {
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
            <MapView
              style={styles.map}
              initialRegion={{
                latitude: origin.latitude,
                longitude: origin.longitude,
                latitudeDelta: 0.05,
                longitudeDelta: 0.05,
              }}
            >
              <Marker coordinate={{ latitude: origin.latitude, longitude: origin.longitude }} title="Origin" />
              <Marker coordinate={{ latitude: destination.latitude, longitude: destination.longitude }} title="Destination" pinColor={colors.primaryGreen} />
              {firstAlt ? (
                <Polyline
                  coordinates={firstAlt.geometry.map(([lat, lng]) => ({ latitude: lat, longitude: lng }))}
                  strokeColor={colors.primaryGreen}
                  strokeWidth={4}
                />
              ) : null}
            </MapView>
          </View>
        ) : null}

        {query.isLoading ? <Text style={styles.loading}>Calculating routes from OpenStreetMap / OSRM...</Text> : null}
        {query.isError ? (
          <ErrorBanner
            message={query.error instanceof Error ? query.error.message : 'Route planning temporarily unavailable.'}
            onRetry={() => query.refetch()}
          />
        ) : null}
        {startError ? <ErrorBanner message={startError} /> : null}

        {alts.map((alt) => (
          <Card key={alt.id} style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.modeTitle}>{TRANSPORT_MODE_LABELS[alt.transport_mode] || alt.transport_mode}</Text>
              <StatusBadge
                label={`Safety ${alt.safety.safety_score ?? '--'}/100 (${alt.safety.data_confidence})`}
                tone={(alt.safety.safety_score ?? 0) >= 75 ? 'green' : 'yellow'}
              />
            </View>
            <Text style={styles.metrics}>
              {alt.distance_km} km • ~{alt.duration_min} min • Est. CO2 saved: {alt.environmental_impact.estimated_co2_saved_kg} kg
            </Text>
            <Text style={styles.summary}>{alt.summary} ({alt.provider})</Text>
            {alt.safety.factors.map((f, i) => (
              <Text key={i} style={styles.factor}>• {f}</Text>
            ))}
            <Text style={styles.disclaimer}>{alt.safety.disclaimer}</Text>
            <PrimaryButton
              label="Start Trip on This Route"
              onPress={() => handleStartTrip(alt)}
              loading={startingId === alt.id}
            />
          </Card>
        ))}

        {!query.isLoading && !query.isError && alts.length === 0 ? (
          <ErrorBanner message="No routes returned for the selected locations." />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  mapContainer: { height: 220, borderRadius: radii.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  map: { flex: 1 },
  loading: { ...typography.body, color: colors.secondaryText, textAlign: 'center', marginVertical: 16 },
  card: { gap: spacing.xs },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  modeTitle: { ...typography.h2, color: colors.primaryText },
  metrics: { fontSize: 14, fontWeight: '700', color: colors.darkForestGreen },
  summary: { ...typography.caption, color: colors.secondaryText },
  factor: { ...typography.caption, color: colors.primaryText },
  disclaimer: { fontSize: 11, color: colors.secondaryText, fontStyle: 'italic', marginVertical: 6 },
});
