import React, { useEffect, useState } from 'react';
import { Linking, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import {
  flushOfflineQueue,
  getCachedLastRoute,
  getCachedLastTrip,
  getCachedTrustedContacts,
  getOfflineQueue,
  OfflineQueuedEvent,
} from '@/services/offlineStore';
import { paathaiApi } from '@/services/paathaiApi';
import { TripRecord, TrustedContact } from '@/types/api';

export default function OfflineEmergencyScreen() {
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [lastTrip, setLastTrip] = useState<TripRecord | null>(null);
  const [lastRoute, setLastRoute] = useState<{ originName: string; destName: string; cached_at: string; route: { distance_km: number; duration_min: number; transport_mode: string } } | null>(null);
  const [queue, setQueue] = useState<OfflineQueuedEvent[]>([]);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const loadOfflineState = async () => {
    const [c, t, r, q] = await Promise.all([
      getCachedTrustedContacts(),
      getCachedLastTrip(),
      getCachedLastRoute(),
      getOfflineQueue(),
    ]);
    setContacts(c);
    setLastTrip(t);
    setLastRoute(r);
    setQueue(q);

    // Refresh cache silently if online
    paathaiApi.listContacts().then((live) => {
      if (live.length > 0) setContacts(live);
    }).catch(() => {});
  };

  useEffect(() => {
    loadOfflineState();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    setSyncMsg(null);
    try {
      const res = await flushOfflineQueue();
      setSyncMsg(`Synchronized ${res.syncedCount} item(s). Pending remaining: ${res.remainingCount}.`);
      setQueue(await getOfflineQueue());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Still offline — queued items preserved safely.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.alertCard}>
          <StatusBadge label="OFFLINE EMERGENCY ACCESS" tone="red" />
          <Text style={styles.title}>Immediate Emergency Shortcut</Text>
          <Text style={styles.body}>
            When offline, server SOS messages cannot be delivered. Call emergency services (112) or call/SMS your cached trusted contacts directly using your phone carrier.
          </Text>
          <PrimaryButton label="Dial 112 (Emergency Services)" variant="danger" onPress={() => Linking.openURL('tel:112')} />
        </Card>

        {error ? <ErrorBanner message={error} /> : null}
        {syncMsg ? <Text style={styles.success}>{syncMsg}</Text> : null}

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Cached Trusted Contacts ({contacts.length})</Text>
          {contacts.length === 0 ? (
            <Text style={styles.muted}>No cached contacts found yet. Open Trusted Circle while online to cache them.</Text>
          ) : (
            contacts.map((c) => (
              <View key={c.id} style={styles.contactRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bold}>{c.name} ({c.relationship})</Text>
                  <Text style={styles.muted}>{c.phone_number}</Text>
                </View>
                <PrimaryButton label="Call" variant="secondary" onPress={() => Linking.openURL(`tel:${c.phone_number}`)} />
              </View>
            ))
          )}
        </Card>

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Last Cached Route & Trip</Text>
          {lastRoute ? (
            <Text style={styles.body}>
              {lastRoute.originName} → {lastRoute.destName} ({lastRoute.route.transport_mode.replace('_', ' ')}, {lastRoute.route.distance_km} km, ~{lastRoute.route.duration_min} min)
            </Text>
          ) : (
            <Text style={styles.muted}>No route cached yet.</Text>
          )}
          {lastTrip ? (
            <Text style={styles.muted}>Last Trip Status: {lastTrip.status} • Started: {new Date(lastTrip.started_at).toLocaleString()}</Text>
          ) : null}
        </Card>

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Offline Sync Queue ({queue.length} queued)</Text>
          <Text style={styles.muted}>
            Queued actions are stored locally and clearly marked offline until server confirmation returns.
          </Text>
          {queue.map((q) => (
            <View key={q.client_event_id} style={styles.queueRow}>
              <Text style={styles.bold}>{q.event_type}</Text>
              <StatusBadge label="QUEUED OFFLINE" tone="yellow" />
            </View>
          ))}
          <PrimaryButton label="Sync Queued Events Now" onPress={handleSync} loading={syncing} />
        </Card>

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Basic Safety Checklist</Text>
          <Text style={styles.muted}>
            • Move to a lit, populated place (hospital, police station, transit hub).{"\n"}
            • Dial 112 directly if you have cellular voice signal even without mobile data.{"\n"}
            • Share your landmark via carrier SMS to your primary trusted contact.
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  alertCard: { backgroundColor: colors.dangerSoft, borderColor: colors.danger, gap: spacing.sm },
  card: { gap: spacing.sm },
  title: { ...typography.h2, color: colors.danger },
  sectionTitle: { ...typography.h3, color: colors.primaryText },
  body: { ...typography.body, color: colors.primaryText, lineHeight: 20 },
  muted: { ...typography.caption, color: colors.secondaryText, lineHeight: 18 },
  bold: { fontSize: 13, fontWeight: '700', color: colors.primaryText },
  success: { backgroundColor: colors.secondaryGreen, color: colors.darkForestGreen, padding: 10, borderRadius: 10, fontWeight: '700' },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  queueRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
});
