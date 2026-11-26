import React, { useEffect, useState } from 'react';
import { Linking, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { AlertOctagon } from 'lucide-react-native';
import { Card, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { APP_CONFIG } from '@/constants/config';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useTripStore } from '@/store/tripStore';

export default function SosScreen() {
  const { activeTrip, activeSos, setActiveSos } = useTripStore();
  const [countdown, setCountdown] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dispatchSos = async () => {
    setBusy(true);
    setError(null);
    try {
      let lat: number = APP_CONFIG.defaultRegion.latitude;
      let lng: number = APP_CONFIG.defaultRegion.longitude;
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      }
      const inc = await paathaiApi.triggerSos({
        latitude: lat,
        longitude: lng,
        trip_id: activeTrip?.id,
        notes: 'Triggered from mobile SOS screen',
      });
      setActiveSos(inc);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to trigger SOS');
    } finally {
      setBusy(false);
      setCountdown(null);
    }
  };

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      dispatchSos();
      return;
    }
    const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  const handleCancelIncident = async () => {
    if (!activeSos) return;
    setBusy(true);
    try {
      const updated = await paathaiApi.cancelSos(activeSos.id);
      setActiveSos(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Cancel failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveIncident = async () => {
    if (!activeSos) return;
    setBusy(true);
    try {
      const updated = await paathaiApi.resolveSos(activeSos.id);
      setActiveSos(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Resolve failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.warningCard}>
          <View style={styles.row}>
            <AlertOctagon size={24} color={colors.danger} />
            <Text style={styles.title}>Emergency SOS</Text>
          </View>
          <Text style={styles.body}>
            PAATHAI logs your latest coordinates and notifies configured trusted contacts. It does NOT automatically contact police or 112 emergency services.
          </Text>
          <PrimaryButton label="Dial 112 (Emergency Services)" variant="danger" onPress={() => Linking.openURL('tel:112')} />
        </Card>

        {error ? <ErrorBanner message={error} /> : null}

        {countdown !== null ? (
          <Card style={styles.countdownCard}>
            <Text style={styles.countText}>Sending SOS in {countdown}s...</Text>
            <View style={styles.btnRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="Send Immediately" variant="danger" onPress={dispatchSos} loading={busy} />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="Abort" variant="outline" onPress={() => setCountdown(null)} />
              </View>
            </View>
          </Card>
        ) : !activeSos || activeSos.status === 'cancelled' || activeSos.status === 'resolved' ? (
          <Card style={styles.card}>
            <PrimaryButton
              label="Activate SOS (5s Confirmation)"
              variant="danger"
              onPress={() => setCountdown(5)}
              loading={busy}
            />
            <PrimaryButton
              label="Instant SOS Trigger"
              variant="outline"
              onPress={dispatchSos}
              loading={busy}
            />
          </Card>
        ) : (
          <Card style={styles.card}>
            <StatusBadge label={`INCIDENT: ${activeSos.status.toUpperCase()}`} tone="red" />
            <Text style={styles.sub}>
              Coordinates: {activeSos.latitude.toFixed(5)}, {activeSos.longitude.toFixed(5)}
            </Text>
            <Text style={styles.sub}>Share Token: {activeSos.share_token}</Text>
            <Text style={styles.sectionTitle}>Delivery Status</Text>
            {activeSos.notifications.map((n) => (
              <View key={n.id} style={styles.notifRow}>
                <Text style={styles.notifLabel}>{n.recipient_label} ({n.channel})</Text>
                <StatusBadge label={n.delivery_status} tone={n.delivery_status === 'sent' ? 'green' : 'yellow'} />
                {n.error_detail ? <Text style={styles.caption}>{n.error_detail}</Text> : null}
              </View>
            ))}
            <View style={styles.btnRow}>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="Mark Resolved" variant="primary" onPress={handleResolveIncident} loading={busy} />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton label="Cancel SOS" variant="outline" onPress={handleCancelIncident} loading={busy} />
              </View>
            </View>
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md },
  warningCard: { backgroundColor: colors.dangerSoft, borderColor: colors.danger, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { ...typography.h2, color: colors.danger },
  body: { ...typography.body, color: colors.primaryText, lineHeight: 20 },
  countdownCard: { gap: spacing.md, alignItems: 'center' },
  countText: { fontSize: 24, fontWeight: '800', color: colors.danger },
  card: { gap: spacing.md },
  btnRow: { flexDirection: 'row', gap: spacing.sm, width: '100%' },
  sub: { ...typography.body, color: colors.primaryText },
  sectionTitle: { ...typography.h3, color: colors.primaryText, marginTop: 4 },
  notifRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 4 },
  notifLabel: { fontSize: 13, fontWeight: '700', color: colors.primaryText },
  caption: { ...typography.caption, color: colors.secondaryText },
});
