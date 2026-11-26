import React from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight, Shield, Sliders, Users } from 'lucide-react-native';
import { Card, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { useAuthStore } from '@/store/authStore';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout } = useAuthStore();

  const items = [
    { title: 'Transport Preferences', sub: 'Preferred modes & safety weighting', route: '/trips/preferences', icon: Sliders },
    { title: 'Trusted Contacts & SOS', sub: 'Emergency circle & live sharing', route: '/safety/contacts', icon: Users },
    { title: 'Saved Routes & Places', sub: 'Manage frequent destinations', route: '/trips/saved-routes', icon: ChevronRight },
    { title: 'Privacy, Notifications & Security', sub: 'Leaderboard opt-in, DPDP & deletion', route: '/profile/settings', icon: Shield },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.headerCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user?.display_name || 'P')[0].toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.full_name || 'PAATHAI User'}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={{ marginTop: 6 }}>
              <StatusBadge
                label={user?.email_verified ? 'Email Verified' : 'Verification Pending'}
                tone={user?.email_verified ? 'green' : 'yellow'}
              />
            </View>
          </View>
        </Card>

        <Card style={styles.menuCard}>
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Pressable key={item.route} style={styles.menuRow} onPress={() => router.push(item.route as never)}>
                <Icon size={20} color={colors.darkForestGreen} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuTitle}>{item.title}</Text>
                  <Text style={styles.menuSub}>{item.sub}</Text>
                </View>
                <ChevronRight size={18} color={colors.secondaryText} />
              </Pressable>
            );
          })}
        </Card>

        <PrimaryButton
          label="Sign Out"
          variant="danger"
          onPress={async () => {
            await logout();
            router.replace('/(auth)/login');
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  headerCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: 8 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.darkForestGreen, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 22, fontWeight: '800' },
  name: { ...typography.h2, color: colors.primaryText },
  email: { ...typography.caption, color: colors.secondaryText },
  menuCard: { padding: 0, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  menuTitle: { ...typography.h3, color: colors.primaryText },
  menuSub: { ...typography.caption, color: colors.secondaryText },
});
