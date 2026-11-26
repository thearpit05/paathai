import React, { useState } from 'react';
import { Alert, SafeAreaView, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ServerConfigPanel } from '@/components/ServerConfigPanel';
import { Card, ErrorBanner, PrimaryButton } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';

export default function SettingsScreen() {
  const router = useRouter();
  const { privacy, refreshProfile, logout } = useAuthStore();
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(privacy?.leaderboard_opt_in ?? false);
  const [shareMetrics, setShareMetrics] = useState(privacy?.share_anonymized_metrics ?? true);
  const [bgLocation, setBgLocation] = useState(privacy?.background_location_consent ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await paathaiApi.updatePrivacy({
        leaderboard_opt_in: leaderboardOptIn,
        share_anonymized_metrics: shareMetrics,
        background_location_consent: bgLocation,
      });
      await refreshProfile();
      router.back();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save privacy settings');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete PAATHAI Account',
      'This deactivates your account and initiates DPDP Act data deletion. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: async () => {
            await paathaiApi.requestAccountDeletion();
            await logout();
            router.replace('/(auth)/login');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {error ? <ErrorBanner message={error} /> : null}
        <Card style={styles.card}>
          <Text style={styles.title}>Privacy & Consent Controls</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Appear on Public Leaderboard</Text>
            <Switch value={leaderboardOptIn} onValueChange={setLeaderboardOptIn} trackColor={{ true: colors.primaryGreen }} />
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Share Anonymized Sustainability Stats</Text>
            <Switch value={shareMetrics} onValueChange={setShareMetrics} trackColor={{ true: colors.primaryGreen }} />
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Background Location During Active Trips</Text>
            <Switch value={bgLocation} onValueChange={setBgLocation} trackColor={{ true: colors.primaryGreen }} />
          </View>
          <PrimaryButton label="Save Privacy Preferences" onPress={handleSave} loading={saving} />
        </Card>

        <ServerConfigPanel />

        <Card style={styles.card}>
          <Text style={styles.title}>Data Rights (DPDP Act)</Text>
          <Text style={styles.sub}>
            You may request account deactivation and personal data deletion at any time.
          </Text>
          <PrimaryButton label="Request Account Deletion" variant="danger" onPress={handleDeleteAccount} />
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
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { ...typography.body, color: colors.primaryText, flex: 1, paddingRight: 10 },
  sub: { ...typography.caption, color: colors.secondaryText },
});
