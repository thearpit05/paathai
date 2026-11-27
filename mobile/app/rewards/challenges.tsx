import React, { useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';

export default function ChallengesScreen() {
  const qc = useQueryClient();
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({ queryKey: ['eco-challenges'], queryFn: paathaiApi.listChallenges });

  const joinMutation = useMutation({
    mutationFn: paathaiApi.joinChallenge,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['eco-challenges'] }),
    onError: (err: unknown) => setError(err instanceof Error ? err.message : 'Unable to join challenge'),
  });

  const claimMutation = useMutation({
    mutationFn: paathaiApi.claimChallenge,
    onSuccess: async (res) => {
      setError(null);
      setNotice(`Credited +${res.points_awarded} Eco Points! New balance: ${res.points_balance} pts.`);
      await refreshProfile();
      qc.invalidateQueries({ queryKey: ['eco-challenges'] });
    },
    onError: (err: unknown) => setError(err instanceof Error ? err.message : 'Unable to claim reward'),
  });

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {error ? <ErrorBanner message={error} /> : null}

        {(query.data || []).map((ch) => (
          <Card key={ch.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <StatusBadge label={`+${ch.reward_points} PTS`} tone="green" />
              <StatusBadge label={ch.claimed ? 'CLAIMED' : ch.joined ? 'JOINED' : 'OPEN'} tone={ch.claimed ? 'blue' : 'neutral'} />
            </View>
            <Text style={styles.title}>{ch.title}</Text>
            <Text style={styles.body}>{ch.description}</Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${ch.progress_pct}%` }]} />
            </View>
            <Text style={styles.caption}>
              Progress: {ch.progress_value} / {ch.target_value} ({ch.progress_pct}%) • Window: {ch.duration_days}d
            </Text>
            {!ch.joined ? (
              <PrimaryButton label="Join Challenge" onPress={() => joinMutation.mutate(ch.id)} />
            ) : ch.eligible_to_claim ? (
              <PrimaryButton label={`Claim +${ch.reward_points} Eco Points`} onPress={() => claimMutation.mutate(ch.id)} />
            ) : ch.claimed ? (
              <PrimaryButton label="Reward Credited" variant="secondary" disabled onPress={() => {}} />
            ) : (
              <PrimaryButton label="Complete Verified Trips to Unlock" variant="outline" disabled onPress={() => {}} />
            )}
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  notice: { backgroundColor: colors.secondaryGreen, color: colors.darkForestGreen, padding: 12, borderRadius: 10, fontWeight: '700' },
  card: { gap: spacing.xs },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...typography.h3, color: colors.primaryText, marginTop: 4 },
  body: { ...typography.body, color: colors.secondaryText },
  progressTrack: { height: 8, backgroundColor: colors.border, borderRadius: radii.pill, overflow: 'hidden', marginVertical: 6 },
  progressFill: { height: '100%', backgroundColor: colors.primaryGreen },
  caption: { ...typography.caption, color: colors.primaryText, marginBottom: 6 },
});
