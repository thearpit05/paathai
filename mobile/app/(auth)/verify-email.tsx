import React, { useState } from 'react';
import { SafeAreaView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, ErrorBanner, PrimaryButton } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';

export default function VerifyEmailScreen() {
  const router = useRouter();
  const { user, refreshProfile } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleVerify = async () => {
    setError(null);
    setLoading(true);
    try {
      await paathaiApi.verifyEmail();
      await refreshProfile();
      router.replace('/(auth)/permissions');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Card>
        <Text style={styles.title}>Verify Your Email</Text>
        <Text style={styles.body}>
          Account email: {user?.email || 'your email'}. Verification protects account recovery and trusted contact safety alerts.
        </Text>
        {error ? <ErrorBanner message={error} /> : null}
        <PrimaryButton label="Confirm Email Verification" onPress={handleVerify} loading={loading} />
      </Card>
      <PrimaryButton label="Continue to Permissions" variant="outline" onPress={() => router.replace('/(auth)/permissions')} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: spacing.xl, justifyContent: 'center', gap: spacing.lg },
  title: { ...typography.h1, color: colors.primaryText, marginBottom: 8 },
  body: { ...typography.body, color: colors.secondaryText, marginBottom: spacing.lg, lineHeight: 20 },
});
