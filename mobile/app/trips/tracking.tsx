import React, { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { PaathaiMap } from '@/components/PaathaiMap';
import { Card, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { cacheLastTrip, enqueueOfflineEvent } from '@/services/offlineStore';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';
import { useTripStore } from '@/store/tripStore';
import { GuardianAlert } from '@/types/api';

export default function RideTrackingScreen() {
  const router = useRouter();
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const { activeTrip, selectedRoute, setActiveTrip, setLastCompletedSummary } = useTripStore();
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(
    activeTrip ? { latitude: activeTrip.origin_lat, longitude: activeTrip.origin_lng } : null
  );
  const [distanceKm, setDistanceKm] = useState(0);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [guardianAlerts, setGuardianAlerts] = useState<GuardianAlert[]>([]);
  const [etaLabel, setEtaLabel] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    if (!activeTrip) return;
    cacheLastTrip(activeTrip).catch(() => {});
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;

    const runGuardianCheck = async (lat: number, lng: number) => {
      try {
        const gRes = await paathaiApi.evaluateGuardian({
          trip_id: activeTrip.id,
          current_lat: lat,
          current_lng: lng,
        });
        if (!cancelled) {
          setGuardianAlerts((gRes.alerts || []).filter((a) => !a.confirmed_safe));
          if (gRes.eta_iso) {
            setEtaLabel(new Date(gRes.eta_iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
          }
        }
      } catch {
        // Offline or transient error
      }
    };

    runGuardianCheck(activeTrip.origin_lat, activeTrip.origin_lng);

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('GPS permission is required for live trip tracking.');
        return;
      }
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 8000, distanceInterval: 20 },
        async (loc) => {
          if (cancelled) return;
          const pt = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
          setCoords(pt);
          try {
            const res = await paathaiApi.uploadTripLocations(activeTrip.id, [
              {
                latitude: pt.latitude,
                longitude: pt.longitude,
                accuracy_m: loc.coords.accuracy ?? undefined,
                speed_mps: loc.coords.speed ?? undefined,
              },
            ]);
            setDistanceKm(res.actual_distance_km);
            setOfflineNotice(null);
            await runGuardianCheck(pt.latitude, pt.longitude);
          } catch {
            setOfflineNotice('Connection lost — caching checkpoints locally for sync.');
            await enqueueOfflineEvent('trip_event', {
              trip_id: activeTrip.id,
              event_type: 'offline_gps_checkpoint',
              meta: pt,
            }).catch(() => {});
          }
        }
      );
    })();

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [activeTrip]);

  const handleGuardianResponse = async (alertId: string, response: 'safe' | 'escalate') => {
    try {
      const res = await paathaiApi.checkInGuardian(alertId, response);
      setGuardianAlerts((prev) => prev.filter((a) => a.id !== alertId));
      if (response === 'escalate' && res.notice) {
        setError(res.notice);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send check-in');
    }
  };

  const handleShareJourney = async () => {
    if (!activeTrip) return;
    try {
      const res = await paathaiApi.shareJourney(activeTrip.id);
      setShareToken(res.share_token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to share journey');
    }
  };

  const handleComplete = async () => {
    if (!activeTrip) return;
    setCompleting(true);
    setError(null);
    try {
      const res = await paathaiApi.completeTrip(
        activeTrip.id,
        coords ? { end_lat: coords.latitude, end_lng: coords.longitude } : undefined
      );
      setLastCompletedSummary(res);
      setActiveTrip(null);
      await refreshProfile();
      router.replace('/trips/summary');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to complete trip');
    } finally {
      setCompleting(false);
    }
  };

  if (!activeTrip) {
    return (
      <SafeAreaView style={styles.empty}>
        <Text style={styles.title}>No Active Trip</Text>
        <PrimaryButton label="Plan a Trip" onPress={() => router.replace('/trips/plan')} />
      </SafeAreaView>
    );
  }

  const activeAlert = guardianAlerts[0];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.map}>
        <PaathaiMap
          center={{
            latitude: coords?.latitude ?? activeTrip.origin_lat,
            longitude: coords?.longitude ?? activeTrip.origin_lng,
          }}
          zoom={15}
          markers={[
            ...(coords ? [{ id: 'me', latitude: coords.latitude, longitude: coords.longitude, title: 'You', color: colors.primaryGreen }] : []),
            { id: 'dest', latitude: activeTrip.dest_lat, longitude: activeTrip.dest_lng, title: activeTrip.dest_name || 'Destination', color: colors.navyBlue },
          ]}
          polyline={selectedRoute ? selectedRoute.geometry : []}
          polylineColor={colors.primaryGreen}
        />
      </View>

      <View style={styles.sheet}>
        {error ? <ErrorBanner message={error} /> : null}
        {offlineNotice ? <Text style={styles.offlineBanner}>{offlineNotice}</Text> : null}

        {activeAlert ? (
          <Card style={styles.guardianCard}>
            <StatusBadge label="JOURNEY GUARDIAN CHECK-IN" tone="yellow" />
            <Text style={styles.guardianText}>{activeAlert.message}</Text>
            <View style={styles.actions}>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="I'm Safe" onPress={() => handleGuardianResponse(activeAlert.id, 'safe')} />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="Need Help" variant="danger" onPress={() => handleGuardianResponse(activeAlert.id, 'escalate')} />
              </View>
            </View>
          </Card>
        ) : null}

        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <StatusBadge label="GPS TRACKING ACTIVE" tone="green" />
            <Text style={styles.mode}>
              {activeTrip.transport_mode.replace('_', ' ').toUpperCase()} {etaLabel ? `• ETA ${etaLabel}` : ''}
            </Text>
          </View>
          <Text style={styles.statText}>
            Tracked: {distanceKm.toFixed(2)} km / Planned: {activeTrip.planned_distance_km} km
          </Text>
          {shareToken ? <Text style={styles.shareText}>Live Share Token: {shareToken}</Text> : null}
          <View style={styles.actions}>
            <View style={{ flex: 1 }}>
              <PrimaryButton label="Share Live" variant="secondary" onPress={handleShareJourney} />
            </View>
            <View style={{ flex: 1 }}>
              <PrimaryButton label="Guardian" variant="outline" onPress={() => router.push('/safety/guardian')} />
            </View>
            <View style={{ flex: 1 }}>
              <PrimaryButton label="SOS" variant="danger" onPress={() => router.push('/safety/sos')} />
            </View>
          </View>
          <PrimaryButton label="Confirm Safe Arrival & End Trip" onPress={handleComplete} loading={completing} />
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  empty: { flex: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  map: { flex: 1 },
  sheet: { padding: spacing.md, backgroundColor: colors.background, gap: spacing.sm },
  offlineBanner: { backgroundColor: colors.softYellow, color: colors.warning, padding: 8, borderRadius: 8, fontSize: 12, fontWeight: '700' },
  guardianCard: { backgroundColor: colors.softYellow, borderColor: colors.warning, gap: spacing.sm },
  guardianText: { fontSize: 13, fontWeight: '600', color: colors.primaryText },
  card: { gap: spacing.sm, borderRadius: radii.xl },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...typography.h2, color: colors.primaryText, textAlign: 'center' },
  mode: { fontSize: 12, fontWeight: '700', color: colors.navyBlue },
  statText: { ...typography.h3, color: colors.primaryText },
  shareText: { fontSize: 12, color: colors.navyBlue, backgroundColor: colors.lightBlue, padding: 8, borderRadius: 8 },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
