import React, { useState } from 'react';
import { SafeAreaView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { ErrorBanner, FormInput, PrimaryButton } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await paathaiApi.forgotPassword(email.trim());
      setNotice(res.note);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to request reset');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Reset Password</Text>
      <Text style={styles.subtitle}>Enter your registered email address to request a reset link.</Text>
      {error ? <ErrorBanner message={error} /> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <FormInput
        label="Email Address"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="you@example.com"
      />
      <PrimaryButton label="Send Reset Request" onPress={handleSubmit} loading={loading} />
      <PrimaryButton label="Back to Login" variant="outline" onPress={() => router.back()} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: spacing.xl, gap: spacing.md, paddingTop: 48 },
  title: { ...typography.h1, color: colors.primaryText },
  subtitle: { ...typography.body, color: colors.secondaryText, marginBottom: spacing.sm },
  notice: { backgroundColor: colors.lightBlue, color: colors.navyBlue, padding: spacing.md, borderRadius: 12, fontSize: 13 },
});
