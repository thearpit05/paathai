import React from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  Compass,
  Gift,
  Hospital,
  Leaf,
  Mic,
  Navigation,
  ShieldAlert,
  Trophy,
  Wallet,
  WifiOff,
} from 'lucide-react-native';
import { Card, ErrorBanner, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';

export default function HomeScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const overviewQuery = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: paathaiApi.getAnalyticsOverview,
  });
  const reportsQuery = useQuery({
    queryKey: ['nearby-reports'],
    queryFn: () => paathaiApi.listReports(),
  });
  const tripsQuery = useQuery({
    queryKey: ['recent-trips'],
    queryFn: paathaiApi.listTrips,
  });

  const overview = overviewQuery.data;
  const recentReports = (reportsQuery.data || []).slice(0, 3);
  const recentTrips = (tripsQuery.data || []).slice(0, 3);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>Hello, {user?.display_name || 'Traveller'}</Text>
            <Text style={styles.cityText}>{user?.home_city || 'Bengaluru'} • Smarter. Safer. Greener.</Text>
          </View>
          <View style={styles.headerIcons}>
            <Pressable style={styles.iconBtn} onPress={() => router.push('/profile/notifications')}>
              <Bell size={20} color={colors.primaryText} />
            </Pressable>
            <Pressable style={styles.sosPill} onPress={() => router.push('/safety/sos')}>
              <ShieldAlert size={16} color={colors.white} />
              <Text style={styles.sosPillText}>SOS</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.heroBanner}>
          <StatusBadge label="v1.1 • SMART MOBILITY & GUARDIAN" tone="green" />
          <Text style={styles.heroTitle}>Where are you travelling today?</Text>
          <Text style={styles.heroSubtitle}>
            Predictive destination search, intelligent route comparison, Journey Guardian & eco challenges.
          </Text>
          <PrimaryButton
            label="Plan Your Trip"
            onPress={() => router.push('/trips/plan')}
          />
        </View>

        {overviewQuery.isError ? (
          <ErrorBanner message="Could not load live summary from backend." onRetry={() => overviewQuery.refetch()} />
        ) : null}

        <View style={styles.quickGrid}>
          <Pressable style={styles.quickCard} onPress={() => router.push('/safety/places')}>
            <Hospital size={22} color={colors.danger} />
            <Text style={styles.quickTitle}>Safe Places</Text>
            <Text style={styles.quickSub}>Hospitals & police</Text>
          </Pressable>
          <Pressable style={styles.quickCard} onPress={() => router.push('/assistant')}>
            <Mic size={22} color={colors.primaryGreen} />
            <Text style={styles.quickTitle}>AI Assistant</Text>
            <Text style={styles.quickSub}>Hindi & English</Text>
          </Pressable>
          <Pressable style={styles.quickCard} onPress={() => router.push('/crowd')}>
            <AlertTriangle size={22} color={colors.warning} />
            <Text style={styles.quickTitle}>Crowd Insights</Text>
            <Text style={styles.quickSub}>{reportsQuery.data?.length ?? 0} active reports</Text>
          </Pressable>
          <Pressable style={styles.quickCard} onPress={() => router.push('/rewards/challenges')}>
            <Trophy size={22} color={colors.primaryGreen} />
            <Text style={styles.quickTitle}>Eco Challenges</Text>
            <Text style={styles.quickSub}>Streaks & goals</Text>
          </Pressable>
          <Pressable style={styles.quickCard} onPress={() => router.push('/budget')}>
            <Wallet size={22} color={colors.navyBlue} />
            <Text style={styles.quickTitle}>Travel Budget</Text>
            <Text style={styles.quickSub}>Expenses & fares</Text>
          </Pressable>
          <Pressable style={styles.quickCard} onPress={() => router.push('/safety/offline')}>
            <WifiOff size={22} color={colors.darkForestGreen} />
            <Text style={styles.quickTitle}>Offline SOS</Text>
            <Text style={styles.quickSub}>Cached & sync</Text>
          </Pressable>
          <Pressable style={styles.quickCard} onPress={() => router.push('/rewards')}>
            <Gift size={22} color={colors.primaryGreen} />
            <Text style={styles.quickTitle}>Eco Rewards</Text>
            <Text style={styles.quickSub}>{user?.points_balance ?? 0} pts</Text>
          </Pressable>
          <Pressable style={styles.quickCard} onPress={() => router.push('/safety/guardian')}>
            <ShieldAlert size={22} color={colors.navyBlue} />
            <Text style={styles.quickTitle}>Guardian Mode</Text>
            <Text style={styles.quickSub}>Trip check-ins</Text>
          </Pressable>
        </View>

        <Card style={styles.sectionCard}>
          <View style={styles.sectionHead}>
            <Leaf size={18} color={colors.primaryGreen} />
            <Text style={styles.sectionTitle}>Environmental Summary</Text>
          </View>
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{overview?.estimated_co2_saved_kg ?? 0} kg</Text>
              <Text style={styles.statLabel}>Est. CO2 Saved</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{overview?.completed_trips ?? 0}</Text>
              <Text style={styles.statLabel}>Verified Trips</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{overview?.total_distance_km ?? 0} km</Text>
              <Text style={styles.statLabel}>Distance</Text>
            </View>
          </View>
        </Card>

        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeadBetween}>
            <View style={styles.sectionHead}>
              <AlertTriangle size={18} color={colors.warning} />
              <Text style={styles.sectionTitle}>Nearby Crowd Reports</Text>
            </View>
            <Pressable onPress={() => router.push('/crowd')}>
              <Text style={styles.seeAll}>View Map</Text>
            </Pressable>
          </View>
          {recentReports.length === 0 ? (
            <Text style={styles.muted}>No active community reports in your area.</Text>
          ) : (
            recentReports.map((r) => (
              <View key={r.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{r.category.replace('_', ' ').toUpperCase()}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>{r.description}</Text>
                </View>
                <StatusBadge
                  label={r.is_verified ? 'Verified' : 'Unverified'}
                  tone={r.is_verified ? 'green' : 'yellow'}
                />
              </View>
            ))
          )}
        </Card>

        <Card style={styles.sectionCard}>
          <View style={styles.sectionHead}>
            <Navigation size={18} color={colors.navyBlue} />
            <Text style={styles.sectionTitle}>Recent Trips</Text>
          </View>
          {recentTrips.length === 0 ? (
            <Text style={styles.muted}>No trips logged yet. Plan your first green trip above.</Text>
          ) : (
            recentTrips.map((t) => (
              <View key={t.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{t.dest_name || t.transport_mode}</Text>
                  <Text style={styles.rowSub}>
                    {t.actual_distance_km} km • {t.transport_mode.replace('_', ' ')}
                  </Text>
                </View>
                <Text style={styles.pointsTag}>+{t.points_awarded} pts</Text>
              </View>
            ))
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  greeting: { ...typography.h1, color: colors.primaryText },
  cityText: { ...typography.caption, color: colors.secondaryText, marginTop: 2 },
  headerIcons: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  sosPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.danger, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill },
  sosPillText: { color: colors.white, fontWeight: '800', fontSize: 12 },
  heroBanner: { backgroundColor: colors.darkForestGreen, borderRadius: radii.xl, padding: spacing.xl, gap: spacing.md },
  heroTitle: { ...typography.heroTitle, color: colors.white },
  heroSubtitle: { ...typography.body, color: '#D3E6DC', lineHeight: 20 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  quickCard: { width: '47.5%', backgroundColor: colors.white, borderRadius: radii.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: 4 },
  quickTitle: { ...typography.h3, color: colors.primaryText, marginTop: 4 },
  quickSub: { ...typography.caption, color: colors.secondaryText },
  sectionCard: { gap: spacing.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionHeadBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { ...typography.h3, color: colors.primaryText },
  seeAll: { color: colors.primaryGreen, fontWeight: '700', fontSize: 13 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statBox: { alignItems: 'center', flex: 1 },
  statValue: { fontSize: 18, fontWeight: '800', color: colors.darkForestGreen },
  statLabel: { ...typography.caption, color: colors.secondaryText, marginTop: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border },
  rowTitle: { fontSize: 13, fontWeight: '700', color: colors.primaryText },
  rowSub: { fontSize: 12, color: colors.secondaryText },
  pointsTag: { color: colors.primaryGreen, fontWeight: '800', fontSize: 13 },
  muted: { ...typography.body, color: colors.secondaryText },
});
