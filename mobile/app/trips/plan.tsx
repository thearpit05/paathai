import React, { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { Star } from 'lucide-react-native';
import { LocationAutocompleteInput } from '@/components/LocationAutocompleteInput';
import { PaathaiMap } from '@/components/PaathaiMap';
import { Card, ErrorBanner, PrimaryButton } from '@/design-system/components';
import { APP_CONFIG } from '@/constants/config';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useTripStore } from '@/store/tripStore';
import { GeocodedPlace } from '@/types/api';

export default function PlanTripScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { origin, destination, setOrigin, setDestination } = useTripStore();
  const [sourceQuery, setSourceQuery] = useState(origin?.name || '');
  const [destQuery, setDestQuery] = useState(destination?.name || '');
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapTarget, setMapTarget] = useState<'origin' | 'dest'>('dest');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadingGps, setLoadingGps] = useState(false);

  const favouritesQuery = useQuery({ queryKey: ['favourite-locations'], queryFn: paathaiApi.listFavourites });
  const recentsQuery = useQuery({ queryKey: ['recent-searches'], queryFn: paathaiApi.getRecentSearches });

  const useCurrentGps = async () => {
    setError(null);
    setLoadingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied. Type your source or tap on the map.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const pt = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setUserCoords(pt);
      const label = `Current Location (${pt.latitude.toFixed(4)}, ${pt.longitude.toFixed(4)})`;
      setOrigin({ name: label, latitude: pt.latitude, longitude: pt.longitude });
      setSourceQuery(label);
    } catch {
      setError('Unable to obtain current GPS fix. Enter a source address or select on map.');
    } finally {
      setLoadingGps(false);
    }
  };

  useEffect(() => {
    if (!origin) {
      useCurrentGps();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveFavourite = async (place: GeocodedPlace) => {
    try {
      await paathaiApi.addFavourite({
        label: place.display_name.split(',')[0].slice(0, 40),
        address: place.display_name,
        latitude: place.latitude,
        longitude: place.longitude,
        category: 'custom',
        place_type: place.place_type || 'general',
        locality: place.locality,
        city: place.city,
      });
      setNotice('Saved to your favourite places.');
      qc.invalidateQueries({ queryKey: ['favourite-locations'] });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save favourite');
    }
  };

  const handleMapTap = async (coords: { latitude: number; longitude: number }) => {
    let label = `Pinned Point (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`;
    try {
      const rev = await paathaiApi.reverseGeocodeLocation(coords.latitude, coords.longitude);
      label = rev.display_name || label;
    } catch {
      // Keep coordinate label if reverse geocode is unavailable
    }
    if (mapTarget === 'origin') {
      setOrigin({ name: label, latitude: coords.latitude, longitude: coords.longitude });
      setSourceQuery(label);
    } else {
      setDestination({ name: label, latitude: coords.latitude, longitude: coords.longitude });
      setDestQuery(label);
    }
    setNotice(`Selected ${mapTarget === 'origin' ? 'source' : 'destination'} from map.`);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {error ? <ErrorBanner message={error} /> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <Card style={styles.card}>
          <LocationAutocompleteInput
            label="Source"
            value={sourceQuery}
            onChangeText={setSourceQuery}
            placeholder="Type city, station, landmark (1+ chars)"
            userCoords={userCoords}
            onSelectPlace={(p) => {
              setOrigin({ name: p.display_name, latitude: p.latitude, longitude: p.longitude });
              setSourceQuery(p.display_name);
            }}
            onSaveFavourite={handleSaveFavourite}
          />
          <PrimaryButton
            label={loadingGps ? 'Locating GPS...' : 'Use Current GPS Location'}
            variant="secondary"
            onPress={useCurrentGps}
            loading={loadingGps}
          />
        </Card>

        <Card style={styles.card}>
          <LocationAutocompleteInput
            label="Destination"
            value={destQuery}
            onChangeText={setDestQuery}
            placeholder="Try 'Luck', 'IIT', or any locality..."
            userCoords={userCoords}
            onSelectPlace={(p) => {
              setDestination({ name: p.display_name, latitude: p.latitude, longitude: p.longitude });
              setDestQuery(p.display_name);
            }}
            onSaveFavourite={handleSaveFavourite}
          />
        </Card>

        {(favouritesQuery.data || []).length > 0 ? (
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Saved Favourites</Text>
            <View style={styles.chipWrap}>
              {(favouritesQuery.data || []).map((fav) => (
                <Pressable
                  key={fav.id}
                  style={styles.quickChip}
                  onPress={() => {
                    setDestination({ name: `${fav.label} — ${fav.address}`, latitude: fav.latitude, longitude: fav.longitude });
                    setDestQuery(`${fav.label} — ${fav.address}`);
                  }}
                >
                  <Star size={13} color={colors.warning} />
                  <Text style={styles.quickChipText}>{fav.label}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
        ) : null}

        {(recentsQuery.data || []).length > 0 ? (
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Recent Searches</Text>
            {(recentsQuery.data || []).slice(0, 4).map((rec, idx) => (
              <Pressable
                key={rec.id || idx}
                style={styles.recentRow}
                onPress={() => {
                  setDestination({ name: rec.display_name, latitude: rec.latitude, longitude: rec.longitude });
                  setDestQuery(rec.display_name);
                }}
              >
                <Text style={styles.recentText} numberOfLines={1}>{rec.display_name}</Text>
              </Pressable>
            ))}
          </Card>
        ) : null}

        <PrimaryButton
          label={showMapPicker ? 'Hide Manual Map Picker' : 'Pick Location on Map'}
          variant="outline"
          onPress={() => setShowMapPicker(!showMapPicker)}
        />

        {showMapPicker ? (
          <Card style={styles.card}>
            <View style={styles.chipWrap}>
              <Pressable
                onPress={() => setMapTarget('origin')}
                style={[styles.togglePill, mapTarget === 'origin' && styles.toggleActive]}
              >
                <Text style={[styles.toggleText, mapTarget === 'origin' && { color: colors.white }]}>Tap sets Source</Text>
              </Pressable>
              <Pressable
                onPress={() => setMapTarget('dest')}
                style={[styles.togglePill, mapTarget === 'dest' && styles.toggleActive]}
              >
                <Text style={[styles.toggleText, mapTarget === 'dest' && { color: colors.white }]}>Tap sets Destination</Text>
              </Pressable>
            </View>
            <View style={styles.mapBox}>
              <PaathaiMap
                center={userCoords || origin || APP_CONFIG.defaultRegion}
                zoom={13}
                markers={[
                  ...(origin ? [{ id: 'o', latitude: origin.latitude, longitude: origin.longitude, title: 'Source', color: colors.navyBlue }] : []),
                  ...(destination ? [{ id: 'd', latitude: destination.latitude, longitude: destination.longitude, title: 'Destination', color: colors.primaryGreen }] : []),
                ]}
                onMapPress={handleMapTap}
              />
            </View>
          </Card>
        ) : null}

        <View style={styles.footerBtns}>
          <PrimaryButton
            label="Transport & Accessibility Preferences"
            variant="outline"
            onPress={() => router.push('/trips/preferences')}
          />
          <PrimaryButton
            label="Compare Route Alternatives"
            disabled={!origin || !destination}
            onPress={() => router.push('/trips/results')}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  card: { gap: spacing.sm },
  notice: { backgroundColor: colors.secondaryGreen, color: colors.darkForestGreen, padding: 10, borderRadius: 10, fontSize: 12, fontWeight: '600' },
  sectionTitle: { ...typography.h3, color: colors.primaryText },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.softYellow, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill },
  quickChipText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
  recentRow: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  recentText: { fontSize: 13, color: colors.primaryText },
  togglePill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border },
  toggleActive: { backgroundColor: colors.darkForestGreen, borderColor: colors.darkForestGreen },
  toggleText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
  mapBox: { height: 210, borderRadius: radii.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  footerBtns: { gap: spacing.md, marginTop: spacing.sm },
});
