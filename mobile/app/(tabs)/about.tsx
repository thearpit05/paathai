import React from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text } from 'react-native';
import { APP_CONFIG } from '@/constants/config';
import { Card, StatusBadge } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';

export default function AboutScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.heroCard}>
          <StatusBadge label={`Version ${APP_CONFIG.appVersion}`} tone="green" />
          <Text style={styles.title}>PAATHAI</Text>
          <Text style={styles.tagline}>Smarter. Safer. Greener.</Text>
          <Text style={styles.heroText}>
            PAATHAI is an urban mobility intelligence, safety, and sustainability layer built to empower commuters across India.
          </Text>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.heading}>Mission & Vision</Text>
          <Text style={styles.body}>
            Make every urban trip transparent across time, carbon impact, and corridor hazard awareness—without replacing your preferred navigation tools.
          </Text>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.heading}>Safety & Data Transparency</Text>
          <Text style={styles.body}>
            • Safety scores are community-derived estimates, never guarantees.{"\n"}
            • SOS alerts notify configured trusted contacts; local emergency services (112) must be dialed directly when in danger.{"\n"}
            • Carbon savings use documented IPCC/DEFRA/India GHG Program passenger-km factors.
          </Text>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.heading}>Privacy & Legal (DPDP Act)</Text>
          <Text style={styles.body}>
            PAATHAI collects location strictly for active trip planning, tracking, and safety sharing. You can opt out of public leaderboards or request account deletion anytime in Profile Settings.{"\n"}
            Contact: support@paathai.in
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  heroCard: { backgroundColor: colors.darkForestGreen, gap: spacing.sm, marginTop: 8 },
  title: { fontSize: 28, fontWeight: '800', color: colors.white, letterSpacing: 1.5 },
  tagline: { fontSize: 15, fontWeight: '600', color: colors.secondaryGreen },
  heroText: { ...typography.body, color: '#D3E6DC', lineHeight: 20 },
  card: { gap: 6 },
  heading: { ...typography.h3, color: colors.primaryText },
  body: { ...typography.body, color: colors.secondaryText, lineHeight: 21 },
});
