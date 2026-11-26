import React, { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Award } from 'lucide-react-native';
import { Card, EmptyState, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';

export default function RankScreen() {
  const router = useRouter();
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'all_time'>('weekly');

  const query = useQuery({
    queryKey: ['leaderboard', period],
    queryFn: () => paathaiApi.getLeaderboard(period),
  });

  const data = query.data;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Eco Leaderboard</Text>
        <Text style={styles.subtitle}>Rankings reflect verified ledger transactions from opted-in commuters.</Text>

        <View style={styles.segmentRow}>
          {(['weekly', 'monthly', 'all_time'] as const).map((p) => (
            <Pressable
              key={p}
              onPress={() => setPeriod(p)}
              style={[styles.segmentBtn, period === p && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, period === p && styles.segmentTextActive]}>
                {p === 'all_time' ? 'All Time' : p.charAt(0).toUpperCase() + p.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>

        {data && !data.current_user_opted_in ? (
          <Card style={styles.optInBanner}>
            <Text style={styles.optInTitle}>You are currently private</Text>
            <Text style={styles.optInText}>
              By default, PAATHAI keeps your profile off public rankings. Opt in from Profile Privacy Settings if you want to compete.
            </Text>
            <PrimaryButton
              label="Manage Privacy Settings"
              variant="secondary"
              onPress={() => router.push('/profile/settings')}
            />
          </Card>
        ) : null}

        {query.isError ? (
          <ErrorBanner message="Failed to load leaderboard." onRetry={() => query.refetch()} />
        ) : null}

        {data?.entries?.length === 0 ? (
          <EmptyState
            title="No public rankings yet"
            subtitle="Opt-in users with verified Eco Points will appear here."
          />
        ) : (
          (data?.entries || []).map((entry) => (
            <Card key={entry.user_id} style={[styles.entryCard, entry.is_current_user && styles.myCard]}>
              <View style={styles.entryLeft}>
                <View style={styles.rankCircle}>
                  <Text style={styles.rankNum}>#{entry.rank}</Text>
                </View>
                <View>
                  <Text style={styles.name}>{entry.display_name}</Text>
                  <Text style={styles.badges}>{entry.badge_count} badges earned</Text>
                </View>
              </View>
              <View style={styles.entryRight}>
                <Award size={16} color={colors.primaryGreen} />
                <Text style={styles.points}>{entry.eco_points} pts</Text>
                {entry.is_current_user ? <StatusBadge label="You" tone="green" /> : null}
              </View>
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
  title: { ...typography.h1, color: colors.primaryText, marginTop: 8 },
  subtitle: { ...typography.body, color: colors.secondaryText },
  segmentRow: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: radii.md, padding: 4, borderWidth: 1, borderColor: colors.border },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: radii.sm, alignItems: 'center' },
  segmentActive: { backgroundColor: colors.darkForestGreen },
  segmentText: { fontSize: 13, fontWeight: '600', color: colors.secondaryText },
  segmentTextActive: { color: colors.white },
  optInBanner: { backgroundColor: colors.lightBlue, gap: spacing.sm },
  optInTitle: { ...typography.h3, color: colors.navyBlue },
  optInText: { ...typography.body, color: colors.navyBlue },
  entryCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  myCard: { borderColor: colors.primaryGreen, borderWidth: 2 },
  entryLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rankCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.secondaryGreen, alignItems: 'center', justifyContent: 'center' },
  rankNum: { fontWeight: '800', color: colors.darkForestGreen },
  name: { ...typography.h3, color: colors.primaryText },
  badges: { ...typography.caption, color: colors.secondaryText },
  entryRight: { alignItems: 'flex-end', gap: 4 },
  points: { fontSize: 16, fontWeight: '800', color: colors.primaryGreen },
});
