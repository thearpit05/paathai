import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Card, ErrorBanner, FormInput, PrimaryButton } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';

export default function GuardianSettingsScreen() {
  const router = useRouter();
  const query = useQuery({ queryKey: ['guardian-settings'], queryFn: paathaiApi.getGuardianSettings });

  const [enabled, setEnabled] = useState(true);
  const [devMonitor, setDevMonitor] = useState(true);
  const [stopMonitor, setStopMonitor] = useState(true);
  const [delayMonitor, setDelayMonitor] = useState(true);
  const [stopMinutes, setStopMinutes] = useState('10');
  const [delayMinutes, setDelayMinutes] = useState('15');
  const [requireCheckIn, setRequireCheckIn] = useState(true);
  const [escalateContacts, setEscalateContacts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.data) {
      setEnabled(query.data.enabled);
      setDevMonitor(query.data.monitor_route_deviation);
      setStopMonitor(query.data.monitor_long_stops);
      setDelayMonitor(query.data.monitor_arrival_delay);
      setStopMinutes(String(query.data.stop_threshold_minutes));
      setDelayMinutes(String(query.data.delay_threshold_minutes));
      setRequireCheckIn(query.data.require_check_in_before_escalation);
      setEscalateContacts(query.data.escalate_to_trusted_contacts);
    }
  }, [query.data]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await paathaiApi.updateGuardianSettings({
        enabled,
        monitor_route_deviation: devMonitor,
        monitor_long_stops: stopMonitor,
        monitor_arrival_delay: delayMonitor,
        stop_threshold_minutes: Math.max(3, Math.min(60, Number(stopMinutes) || 10)),
        delay_threshold_minutes: Math.max(5, Math.min(120, Number(delayMinutes) || 15)),
        require_check_in_before_escalation: requireCheckIn,
        escalate_to_trusted_contacts: escalateContacts,
      });
      router.back();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save Guardian settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {error ? <ErrorBanner message={error} /> : null}
        <Card style={styles.card}>
          <Text style={styles.title}>Journey Guardian Controls</Text>
          <Text style={styles.sub}>
            Journey Guardian asks you to confirm your safety before escalating. Route deviations never automatically fire SOS.
          </Text>
          <View style={styles.row}><Text style={styles.label}>Enable Journey Guardian</Text><Switch value={enabled} onValueChange={setEnabled} trackColor={{ true: colors.primaryGreen }} /></View>
          <View style={styles.row}><Text style={styles.label}>Monitor Route Deviations</Text><Switch value={devMonitor} onValueChange={setDevMonitor} trackColor={{ true: colors.primaryGreen }} /></View>
          <View style={styles.row}><Text style={styles.label}>Monitor Unexpected Long Stops</Text><Switch value={stopMonitor} onValueChange={setStopMonitor} trackColor={{ true: colors.primaryGreen }} /></View>
          <View style={styles.row}><Text style={styles.label}>Monitor Arrival Delays</Text><Switch value={delayMonitor} onValueChange={setDelayMonitor} trackColor={{ true: colors.primaryGreen }} /></View>
          <View style={styles.row}><Text style={styles.label}>Require Check-In Before Escalation</Text><Switch value={requireCheckIn} onValueChange={setRequireCheckIn} trackColor={{ true: colors.primaryGreen }} /></View>
          <View style={styles.row}><Text style={styles.label}>Allow Trusted Contact Escalation</Text><Switch value={escalateContacts} onValueChange={setEscalateContacts} trackColor={{ true: colors.primaryGreen }} /></View>
          <FormInput label="Long Stop Threshold (minutes, 3–60)" value={stopMinutes} onChangeText={setStopMinutes} keyboardType="numeric" />
          <FormInput label="Arrival Delay Threshold (minutes, 5–120)" value={delayMinutes} onChangeText={setDelayMinutes} keyboardType="numeric" />
          <PrimaryButton label="Save Guardian Settings" onPress={handleSave} loading={saving} />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.lg },
  card: { gap: spacing.md },
  title: { ...typography.h3, color: colors.primaryText },
  sub: { ...typography.caption, color: colors.secondaryText, lineHeight: 18 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { ...typography.body, color: colors.primaryText, flex: 1, paddingRight: 10 },
});
