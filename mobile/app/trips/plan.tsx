import React, { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { MapPin, Navigation } from 'lucide-react-native';
import { Card, ErrorBanner, FormInput, PrimaryButton } from '@/design-system/components';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useTripStore } from '@/store/tripStore';
import { GeocodedPlace } from '@/types/api';

export default function PlanTripScreen() {
  const router = useRouter();
  const { origin, destination, setOrigin, setDestination } = useTripStore();
  const [sourceQuery, setSourceQuery] = useState(origin?.name || '');
  const [destQuery, setDestQuery] = useState(destination?.name || '');
  const [results, setResults] = useState<GeocodedPlace[]>([]);
  const [searchingField, setSearchingField] = useState<'origin' | 'dest' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingGps, setLoadingGps] = useState(false);

  const useCurrentGps = async () => {
    setError(null);
    setLoadingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission is required to detect your current position.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const label = `Current Location (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`;
      setOrigin({ name: label, latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      setSourceQuery(label);
    } catch {
      setError('Unable to obtain current GPS fix. Enter a source address manually.');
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

  const searchPlace = async (field: 'origin' | 'dest', q: string) => {
    setError(null);
    if (q.trim().length < 2) {
      setError('Enter at least 2 characters to search.');
      return;
    }
    setSearchingField(field);
    try {
      const places = await paathaiApi.geocode(q.trim());
      setResults(places);
      if (places.length === 0) {
        setError('No matching locations found. Try a broader landmark or city name.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Location search unavailable');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {error ? <ErrorBanner message={error} /> : null}

        <Card style={styles.card}>
          <FormInput
            label="Source"
            value={sourceQuery}
            onChangeText={setSourceQuery}
            placeholder="Search origin or use current GPS"
          />
          <View style={styles.btnRow}>
            <View style={{ flex: 1 }}>
              <PrimaryButton label={loadingGps ? 'Locating...' : 'Use GPS'} variant="secondary" onPress={useCurrentGps} loading={loadingGps} />
            </View>
            <View style={{ flex: 1 }}>
              <PrimaryButton label="Search Origin" variant="outline" onPress={() => searchPlace('origin', sourceQuery)} />
            </View>
          </View>
        </Card>

        <Card style={styles.card}>
          <FormInput
            label="Destination"
            value={destQuery}
            onChangeText={setDestQuery}
            placeholder="Search destination (e.g., Indiranagar, Bengaluru)"
          />
          <PrimaryButton label="Search Destination" variant="secondary" onPress={() => searchPlace('dest', destQuery)} />
        </Card>

        {results.length > 0 ? (
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>
              Select {searchingField === 'origin' ? 'Origin' : 'Destination'}
            </Text>
            {results.map((place, idx) => (
              <Pressable
                key={`${place.latitude}-${idx}`}
                style={styles.resultRow}
                onPress={() => {
                  const chosen = { name: place.display_name, latitude: place.latitude, longitude: place.longitude };
                  if (searchingField === 'origin') {
                    setOrigin(chosen);
                    setSourceQuery(place.display_name);
                  } else {
                    setDestination(chosen);
                    setDestQuery(place.display_name);
                  }
                  setResults([]);
                }}
              >
                <MapPin size={18} color={colors.primaryGreen} />
                <Text style={styles.resultText}>{place.display_name}</Text>
              </Pressable>
            ))}
          </Card>
        ) : null}

        <View style={styles.footerBtns}>
          <PrimaryButton
            label="Choose Transport Preferences"
            variant="outline"
            onPress={() => router.push('/trips/preferences')}
          />
          <PrimaryButton
            label="Find Route Alternatives"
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
  scroll: { padding: spacing.lg, gap: spacing.md },
  card: { gap: spacing.sm },
  btnRow: { flexDirection: 'row', gap: spacing.sm },
  sectionTitle: { ...typography.h3, color: colors.primaryText, marginBottom: 4 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  resultText: { flex: 1, fontSize: 13, color: colors.primaryText },
  footerBtns: { gap: spacing.md, marginTop: spacing.sm },
});
