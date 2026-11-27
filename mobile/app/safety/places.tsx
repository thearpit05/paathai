import React, { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { PaathaiMap } from '@/components/PaathaiMap';
import { Card, EmptyState, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { APP_CONFIG } from '@/constants/config';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useTripStore } from '@/store/tripStore';

const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'hospital', label: 'Hospitals' },
  { key: 'police', label: 'Police' },
  { key: 'pharmacy', label: 'Pharmacies' },
  { key: 'fuel', label: 'Petrol Pumps' },
  { key: 'transit_station', label: 'Transit' },
];

export default function NearbySafePlacesScreen() {
  const router = useRouter();
  const { setOrigin, setDestination } = useTripStore();
  const [category, setCategory] = useState('all');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>(APP_CONFIG.defaultRegion);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  useEffect(() => {
    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        }
      } catch {
        // Keep default region if GPS unavailable
      }
    })();
  }, []);

  const query = useQuery({
    queryKey: ['safe-places', coords.latitude.toFixed(3), coords.longitude.toFixed(3), category],
    queryFn: () => paathaiApi.getNearbySafePlaces(coords.latitude, coords.longitude, category, 3500),
  });

  const places = query.data?.places || [];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {CATEGORIES.map((c) => (
            <Pressable
              key={c.key}
              onPress={() => setCategory(c.key)}
              style={[styles.chip, category === c.key && styles.chipActive]}
            >
              <Text style={[styles.chipText, category === c.key && styles.chipTextActive]}>{c.label}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <PrimaryButton label="List View" variant={viewMode === 'list' ? 'primary' : 'outline'} onPress={() => setViewMode('list')} />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton label="Map View" variant={viewMode === 'map' ? 'primary' : 'outline'} onPress={() => setViewMode('map')} />
          </View>
        </View>

        {query.isError ? (
          <ErrorBanner
            message={query.error instanceof Error ? query.error.message : 'Unable to load safe places.'}
            onRetry={() => query.refetch()}
          />
        ) : null}

        {viewMode === 'map' ? (
          <View style={styles.mapBox}>
            <PaathaiMap
              center={coords}
              zoom={13}
              markers={[
                { id: 'me', latitude: coords.latitude, longitude: coords.longitude, title: 'You', color: colors.navyBlue },
                ...places.map((p) => ({
                  id: p.id,
                  latitude: p.latitude,
                  longitude: p.longitude,
                  title: p.name,
                  description: `${p.category} • ${p.distance_km} km • ${p.opening_hours}`,
                  color: p.category === 'hospital' ? colors.danger : colors.primaryGreen,
                })),
              ]}
            />
          </View>
        ) : null}

        {query.data?.source ? (
          <Text style={styles.meta}>
            Source: {query.data.source} • Updated: {query.data.fetched_at}
          </Text>
        ) : null}

        {!query.isLoading && places.length === 0 ? (
          <EmptyState title="No Nearby Facilities Found" subtitle="Try expanding your category filter to All." />
        ) : (
          places.map((p) => (
            <Card key={p.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <StatusBadge label={p.category.replace('_', ' ').toUpperCase()} tone={p.category === 'hospital' ? 'red' : 'blue'} />
                <Text style={styles.dist}>{p.distance_km} km</Text>
              </View>
              <Text style={styles.title}>{p.name}</Text>
              {p.address ? <Text style={styles.sub}>{p.address}</Text> : null}
              <Text style={styles.hours}>
                {p.is_24_7 ? 'Confirmed 24/7 (OSM)' : p.hours_verified ? `Hours: ${p.opening_hours}` : 'Operating hours unavailable'}
              </Text>
              <PrimaryButton
                label="Get Safe Route Here"
                variant="secondary"
                onPress={() => {
                  setOrigin({ name: 'Current Location', latitude: coords.latitude, longitude: coords.longitude });
                  setDestination({ name: p.name, latitude: p.latitude, longitude: p.longitude });
                  router.push('/trips/results');
                }}
              />
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  chips: { gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.darkForestGreen, borderColor: colors.darkForestGreen },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
  chipTextActive: { color: colors.white },
  toggleRow: { flexDirection: 'row', gap: spacing.sm },
  mapBox: { height: 260, borderRadius: radii.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  meta: { ...typography.caption, color: colors.secondaryText },
  card: { gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dist: { fontSize: 13, fontWeight: '800', color: colors.darkForestGreen },
  title: { ...typography.h3, color: colors.primaryText },
  sub: { ...typography.caption, color: colors.secondaryText },
  hours: { fontSize: 12, color: colors.navyBlue, fontWeight: '600' },
});
