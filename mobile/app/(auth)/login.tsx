import React, { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ServerConfigPanel } from '@/components/ServerConfigPanel';
import { ErrorBanner, FormInput, PrimaryButton } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';
import { loginSchema } from '@/validation/schemas';

export default function LoginScreen() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);

  const { control, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    setLoading(true);
    try {
      const res = await paathaiApi.login(values);
      await setSession(res.user, res.access_token, res.refresh_token);
      router.replace('/(auth)/permissions');
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  });

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.brand}>PAATHAI</Text>
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in to plan safer, greener commutes.</Text>

        {serverError ? <ErrorBanner message={serverError} /> : null}

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, value } }) => (
            <FormInput
              label="Email Address"
              value={value}
              onChangeText={onChange}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.com"
              error={errors.email?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, value } }) => (
            <FormInput
              label="Password"
              value={value}
              onChangeText={onChange}
              secureTextEntry
              placeholder="Enter your password"
              error={errors.password?.message}
            />
          )}
        />

        <Pressable onPress={() => router.push('/(auth)/forgot-password')} style={styles.forgotLink}>
          <Text style={styles.linkText}>Forgot Password?</Text>
        </Pressable>

        <PrimaryButton label="Sign In" onPress={onSubmit} loading={loading} />

        <View style={styles.footerRow}>
          <Text style={styles.footerText}>New to PAATHAI?</Text>
          <Pressable onPress={() => router.push('/(auth)/register')}>
            <Text style={styles.linkText}> Create Account</Text>
          </Pressable>
        </View>

        <Pressable onPress={() => setShowServerConfig(!showServerConfig)} style={styles.serverToggle}>
          <Text style={styles.serverToggleText}>
            {showServerConfig ? 'Hide Server Settings' : 'Configure Backend Server URL'}
          </Text>
        </Pressable>

        {showServerConfig ? <ServerConfigPanel onClose={() => setShowServerConfig(false)} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.xl, paddingTop: 48 },
  brand: { fontSize: 14, fontWeight: '800', color: colors.primaryGreen, letterSpacing: 1.5, marginBottom: 8 },
  title: { ...typography.heroTitle, color: colors.primaryText, marginBottom: 4 },
  subtitle: { ...typography.body, color: colors.secondaryText, marginBottom: spacing.xl },
  forgotLink: { alignSelf: 'flex-end', marginBottom: spacing.lg },
  linkText: { color: colors.primaryGreen, fontWeight: '700', fontSize: 14 },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.xl },
  footerText: { color: colors.secondaryText, fontSize: 14 },
  serverToggle: { alignItems: 'center', marginTop: spacing.lg, paddingVertical: 8 },
  serverToggleText: { color: colors.secondaryText, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
});
