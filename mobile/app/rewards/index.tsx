import React, { useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';

export default function RewardsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const balanceQuery = useQuery({ queryKey: ['points-balance'], queryFn: paathaiApi.getPointsBalance });
  const rewardsQuery = useQuery({ queryKey: ['rewards-catalogue'], queryFn: paathaiApi.listRewards });
  const historyQuery = useQuery({ queryKey: ['redemption-history'], queryFn: paathaiApi.getRedemptionHistory });

  const redeemMutation = useMutation({
    mutationFn: (rewardId: string) =>
      paathaiApi.redeemReward(rewardId, `mobile-${rewardId}-${Date.now()}`),
    onSuccess: async (res) => {
      setError(null);
      setMessage(`Redeemed! Voucher Code: ${res.voucher_code}`);
      await refreshProfile();
      qc.invalidateQueries({ queryKey: ['points-balance'] });
      qc.invalidateQueries({ queryKey: ['rewards-catalogue'] });
      qc.invalidateQueries({ queryKey: ['redemption-history'] });
    },
    onError: (err: unknown) => setError(err instanceof Error ? err.message : 'Redemption failed'),
  });

  const balance = balanceQuery.data?.points_balance ?? 0;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.heroCard}>
          <Text style={styles.heroLabel}>AVAILABLE ECO POINTS</Text>
          <Text style={styles.heroValue}>{balance} pts</Text>
          <Text style={styles.heroNote}>Backed by an immutable, transactionally validated ledger.</Text>
        </Card>

        <PrimaryButton
          label="View Green Mobility Challenges"
          variant="secondary"
          onPress={() => router.push('/rewards/challenges')}
        />

        {message ? <Text style={styles.successBanner}>{message}</Text> : null}
        {error ? <ErrorBanner message={error} /> : null}

        <Text style={styles.sectionTitle}>Rewards Catalogue</Text>
        {(rewardsQuery.data || []).map((r) => (
          <Card key={r.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <StatusBadge label={r.category} tone="blue" />
              <Text style={styles.cost}>{r.points_cost} pts</Text>
            </View>
            <Text style={styles.title}>{r.title}</Text>
            <Text style={styles.partner}>{r.partner_name}</Text>
            <Text style={styles.body}>{r.description}</Text>
            <PrimaryButton
              label={balance >= r.points_cost ? 'Redeem Reward' : `Need ${r.points_cost - balance} more pts`}
              disabled={balance < r.points_cost}
              loading={redeemMutation.isPending}
              onPress={() => redeemMutation.mutate(r.id)}
            />
          </Card>
        ))}

        <Text style={styles.sectionTitle}>Redemption History</Text>
        {(historyQuery.data || []).length === 0 ? (
          <Card><Text style={styles.body}>No redemptions yet.</Text></Card>
        ) : (
          (historyQuery.data || []).map((h) => (
            <Card key={h.id} style={styles.card}>
              <Text style={styles.title}>{h.reward_title}</Text>
              <Text style={styles.voucher}>Voucher: {h.voucher_code}</Text>
              <Text style={styles.caption}>Spent {h.points_spent} pts • Status: {h.status}</Text>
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
  heroCard: { backgroundColor: colors.darkForestGreen, gap: 4 },
  heroLabel: { fontSize: 11, fontWeight: '700', color: colors.secondaryGreen, letterSpacing: 1 },
  heroValue: { fontSize: 32, fontWeight: '800', color: colors.white },
  heroNote: { fontSize: 12, color: '#D3E6DC' },
  successBanner: { backgroundColor: colors.secondaryGreen, color: colors.darkForestGreen, padding: 12, borderRadius: 10, fontWeight: '700' },
  sectionTitle: { ...typography.h2, color: colors.primaryText, marginTop: 6 },
  card: { gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cost: { fontSize: 16, fontWeight: '800', color: colors.primaryGreen },
  title: { ...typography.h3, color: colors.primaryText },
  partner: { ...typography.caption, color: colors.navyBlue, fontWeight: '600' },
  body: { ...typography.body, color: colors.secondaryText },
  voucher: { fontSize: 14, fontWeight: '800', color: colors.darkForestGreen },
  caption: { ...typography.caption, color: colors.secondaryText },
});
