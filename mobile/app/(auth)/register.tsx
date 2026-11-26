import React, { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ErrorBanner, FormInput, PrimaryButton } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';
import { registerSchema } from '@/validation/schemas';

export default function RegisterScreen() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { control, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: '', email: '', home_city: 'Bengaluru', password: '', dpdp_consent: true as const },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    setLoading(true);
    try {
      const res = await paathaiApi.register(values);
      await setSession(res.user, res.access_token, res.refresh_token);
      router.replace('/(auth)/verify-email');
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  });

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Create PAATHAI Account</Text>
        <Text style={styles.subtitle}>Join Smarter. Safer. Greener. urban mobility.</Text>

        {serverError ? <ErrorBanner message={serverError} /> : null}

        <Controller
          control={control}
          name="full_name"
          render={({ field: { onChange, value } }) => (
            <FormInput label="Full Name" value={value} onChangeText={onChange} placeholder="Aarav Sharma" error={errors.full_name?.message} />
          )}
        />
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, value } }) => (
            <FormInput label="Email" value={value} onChangeText={onChange} autoCapitalize="none" keyboardType="email-address" placeholder="aarav@example.com" error={errors.email?.message} />
          )}
        />
        <Controller
          control={control}
          name="home_city"
          render={({ field: { onChange, value } }) => (
            <FormInput label="City" value={value} onChangeText={onChange} placeholder="Bengaluru" error={errors.home_city?.message} />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, value } }) => (
            <FormInput label="Password" value={value} onChangeText={onChange} secureTextEntry placeholder="Minimum 8 characters" error={errors.password?.message} />
          )}
        />

        <Controller
          control={control}
          name="dpdp_consent"
          render={({ field: { onChange, value } }) => (
            <View style={styles.consentRow}>
              <Switch value={Boolean(value)} onValueChange={(v) => onChange(v)} trackColor={{ true: colors.primaryGreen }} />
              <Text style={styles.consentText}>
                I agree to the PAATHAI Privacy Policy & Terms (DPDP Act compliant data processing).
              </Text>
            </View>
          )}
        />
        {errors.dpdp_consent ? <Text style={styles.errText}>{errors.dpdp_consent.message}</Text> : null}

        <PrimaryButton label="Create Account" onPress={onSubmit} loading={loading} />

        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <Text style={styles.linkText}>Already have an account? Sign In</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.xl, paddingTop: 36 },
  title: { ...typography.heroTitle, color: colors.primaryText, marginBottom: 4 },
  subtitle: { ...typography.body, color: colors.secondaryText, marginBottom: spacing.xl },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: spacing.lg },
  consentText: { flex: 1, fontSize: 12, color: colors.secondaryText, lineHeight: 17 },
  errText: { color: colors.danger, fontSize: 12, marginBottom: spacing.md },
  backRow: { alignItems: 'center', marginTop: spacing.xl },
  linkText: { color: colors.primaryGreen, fontWeight: '700', fontSize: 14 },
});
