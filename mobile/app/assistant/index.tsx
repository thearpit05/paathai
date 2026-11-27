import React, { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import { Volume2 } from 'lucide-react-native';
import { Card, ErrorBanner, FormInput, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useTripStore } from '@/store/tripStore';

const VOICE_PRESETS = [
  'Mujhe ghar jaana hai',
  'Find the safest route',
  'Nearest hospital batao',
  'How much CO2 will I save?',
  'Start my journey',
  'Share my trip with my trusted contact',
];

export default function VoiceAssistantScreen() {
  const router = useRouter();
  const setDestination = useTripStore((s) => s.setDestination);
  const [utterance, setUtterance] = useState('');
  const [speakEnabled, setSpeakEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    intent: string;
    requires_confirmation: boolean;
    reply: string;
    speech_text: string;
    action: Record<string, any> | null;
  } | null>(null);

  const sendCommand = async (textOverride?: string) => {
    const query = (textOverride ?? utterance).trim();
    if (!query) return;
    setLoading(true);
    setError(null);
    try {
      const res = await paathaiApi.interpretAssistant({ utterance: query, language: 'auto' });
      setResult(res);
      if (speakEnabled && res.speech_text) {
        Speech.stop();
        Speech.speak(res.speech_text, { language: 'en-IN' });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Assistant temporarily unavailable');
    } finally {
      setLoading(false);
    }
  };

  const executeAction = () => {
    if (!result?.action) return;
    const act = result.action;
    if (act.type === 'plan_destination' && act.destination) {
      setDestination(act.destination);
      router.push('/trips/results');
    } else if (act.route) {
      router.push(act.route as never);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <StatusBadge label="HINDI + ENGLISH" tone="green" />
            <Pressable onPress={() => setSpeakEnabled(!speakEnabled)} style={styles.ttsToggle}>
              <Volume2 size={16} color={speakEnabled ? colors.primaryGreen : colors.secondaryText} />
              <Text style={styles.ttsText}>{speakEnabled ? 'Speech On' : 'Muted'}</Text>
            </Pressable>
          </View>
          <Text style={styles.title}>Ask PAATHAI Mobility Assistant</Text>
          <Text style={styles.sub}>
            Type or tap a voice phrase below. Sensitive actions always require your manual confirmation; SOS is never triggered automatically.
          </Text>
          <FormInput
            label="Your Command (Hindi or English)"
            value={utterance}
            onChangeText={setUtterance}
            placeholder="e.g., Mujhe ghar jaana hai"
          />
          <PrimaryButton label="Ask PAATHAI" onPress={() => sendCommand()} loading={loading} />
        </Card>

        {error ? <ErrorBanner message={error} /> : null}

        {result ? (
          <Card style={styles.replyCard}>
            <StatusBadge label={`INTENT: ${result.intent.toUpperCase()}`} tone="blue" />
            <Text style={styles.replyText}>{result.reply}</Text>
            {result.action ? (
              <PrimaryButton
                label={result.requires_confirmation ? 'Confirm & Proceed' : 'Open Now'}
                onPress={executeAction}
              />
            ) : null}
          </Card>
        ) : null}

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Quick Phrases</Text>
          <View style={styles.chips}>
            {VOICE_PRESETS.map((phrase) => (
              <Pressable
                key={phrase}
                style={styles.chip}
                onPress={() => {
                  setUtterance(phrase);
                  sendCommand(phrase);
                }}
              >
                <Text style={styles.chipText}>{phrase}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  card: { gap: spacing.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ttsToggle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ttsText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
  title: { ...typography.h2, color: colors.primaryText },
  sub: { ...typography.caption, color: colors.secondaryText, lineHeight: 18 },
  replyCard: { backgroundColor: colors.secondaryGreen, borderColor: colors.primaryGreen, gap: spacing.sm },
  replyText: { ...typography.body, color: colors.darkForestGreen, fontWeight: '600', lineHeight: 21 },
  sectionTitle: { ...typography.h3, color: colors.primaryText },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.primaryText },
});
