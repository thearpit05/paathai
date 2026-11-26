import React, { useState } from 'react';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Leaf, MapPin, ShieldCheck } from 'lucide-react-native';
import { PrimaryButton } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { useAuthStore } from '@/store/authStore';

const SLIDES = [
  {
    icon: MapPin,
    title: 'Smarter Multi-Modal Travel',
    body: 'Compare walking, cycling, transit, and road routes powered by OpenStreetMap and OSRM with transparent travel times.',
  },
  {
    icon: ShieldCheck,
    title: 'Personal Safety & Community Intelligence',
    body: 'View corridor hazard reports, share live journeys with trusted contacts, and trigger SOS incident tracking when needed.',
  },
  {
    icon: Leaf,
    title: 'Measurable Sustainability & Rewards',
    body: 'Track estimated CO2 savings using documented emission factors and earn verified Eco Points in your ledger.',
  },
];

export default function OnboardingScreen() {
  const [step, setStep] = useState(0);
  const router = useRouter();
  const setOnboardingSeen = useAuthStore((s) => s.setOnboardingSeen);
  const slide = SLIDES[step];
  const Icon = slide.icon;

  const handleNext = () => {
    if (step < SLIDES.length - 1) {
      setStep(step + 1);
    } else {
      setOnboardingSeen();
      router.replace('/(auth)/login');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Icon size={48} color={colors.primaryGreen} />
        </View>
        <Text style={styles.stepLabel}>
          Step {step + 1} of {SLIDES.length}
        </Text>
        <Text style={styles.title}>{slide.title}</Text>
        <Text style={styles.body}>{slide.body}</Text>
        <View style={styles.dots}>
          {SLIDES.map((_, i) => (
            <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        <PrimaryButton
          label={step < SLIDES.length - 1 ? 'Continue' : 'Get Started'}
          onPress={handleNext}
        />
        <PrimaryButton
          label="Skip to Login"
          variant="outline"
          onPress={() => {
            setOnboardingSeen();
            router.replace('/(auth)/login');
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: spacing.xl, justifyContent: 'space-between' },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.md },
  iconCircle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.secondaryGreen,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  stepLabel: { ...typography.caption, color: colors.primaryGreen, fontWeight: '700', marginBottom: 8 },
  title: { ...typography.heroTitle, color: colors.primaryText, textAlign: 'center', marginBottom: 12 },
  body: { ...typography.body, color: colors.secondaryText, textAlign: 'center', lineHeight: 22 },
  dots: { flexDirection: 'row', gap: 8, marginTop: spacing.xl },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 24, backgroundColor: colors.primaryGreen },
  footer: { gap: spacing.md },
});
