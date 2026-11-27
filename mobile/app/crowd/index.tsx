import React, { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { PaathaiMap } from '@/components/PaathaiMap';
import { Card, EmptyState, ErrorBanner, FormInput, PrimaryButton, StatusBadge } from '@/design-system/components';
import { APP_CONFIG, HAZARD_CATEGORY_LABELS } from '@/constants/config';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';

const CATEGORIES = ['pothole', 'poor_lighting', 'accident', 'construction', 'traffic_congestion', 'waterlogging', 'unsafe_road'];

export default function CrowdInsightsScreen() {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState('pothole');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high'>('medium');
  const [description, setDescription] = useState('');
  const [imageUri, setImageUri] = useState<string | undefined>(undefined);
  const [aiDraft, setAiDraft] = useState<{ suggested_category: string; suggested_severity: 'low' | 'medium' | 'high'; confidence: number; note: string } | null>(null);
  const [aiConfirmed, setAiConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reportsQuery = useQuery({
    queryKey: ['crowd-reports'],
    queryFn: () => paathaiApi.listReports(),
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      let lat: number = APP_CONFIG.defaultRegion.latitude;
      let lng: number = APP_CONFIG.defaultRegion.longitude;
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      }
      return paathaiApi.submitReport({
        category,
        severity,
        description: description.trim(),
        latitude: lat,
        longitude: lng,
        imageUri,
      });
    },
    onSuccess: () => {
      setDescription('');
      setImageUri(undefined);
      setShowForm(false);
      setError(null);
      qc.invalidateQueries({ queryKey: ['crowd-reports'] });
    },
    onError: (err: unknown) => setError(err instanceof Error ? err.message : 'Unable to submit report'),
  });

  const voteMutation = useMutation({
    mutationFn: ({ id, vote }: { id: string; vote: 'confirm' | 'dispute' }) => paathaiApi.voteReport(id, vote),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crowd-reports'] }),
    onError: (err: unknown) => setError(err instanceof Error ? err.message : 'Unable to vote'),
  });

  const handleAiSuggest = async () => {
    setError(null);
    try {
      const suggestion = await paathaiApi.classifyHazardDraft({
        description: description.trim(),
        image_hint: imageUri ? 'photo_attached' : undefined,
      });
      setAiDraft(suggestion);
      setAiConfirmed(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to classify draft');
    }
  };

  const pickImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });
    if (!res.canceled && res.assets[0]) {
      setImageUri(res.assets[0].uri);
    }
  };

  const reports = reportsQuery.data || [];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.mapBox}>
          <PaathaiMap
            center={{ latitude: APP_CONFIG.defaultRegion.latitude, longitude: APP_CONFIG.defaultRegion.longitude }}
            zoom={12}
            markers={reports.map((r) => ({
              id: r.id,
              latitude: r.latitude,
              longitude: r.longitude,
              title: `${HAZARD_CATEGORY_LABELS[r.category] || r.category} (${r.is_verified ? 'Verified' : 'Unverified'})`,
              description: r.description,
              color: r.is_verified ? colors.danger : colors.warning,
            }))}
          />
        </View>

        {error ? <ErrorBanner message={error} /> : null}

        <PrimaryButton
          label={showForm ? 'Close Report Form' : 'Report Road Hazard'}
          onPress={() => setShowForm(!showForm)}
        />

        {showForm ? (
          <Card style={styles.card}>
            <Text style={styles.title}>New Community Report</Text>
            <View style={styles.chips}>
              {CATEGORIES.map((c) => (
                <Pressable key={c} onPress={() => setCategory(c)} style={[styles.chip, category === c && styles.chipActive]}>
                  <Text style={[styles.chipText, category === c && styles.chipTextActive]}>
                    {HAZARD_CATEGORY_LABELS[c]}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.chips}>
              {(['low', 'medium', 'high'] as const).map((s) => (
                <Pressable key={s} onPress={() => setSeverity(s)} style={[styles.chip, severity === s && styles.chipActive]}>
                  <Text style={[styles.chipText, severity === s && styles.chipTextActive]}>{s.toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>
            <FormInput
              label="Hazard Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Describe road condition, landmark, and visibility"
              multiline
            />
            <PrimaryButton
              label={imageUri ? 'Photo Attached (Change)' : 'Attach Evidence Photo (Optional)'}
              variant="outline"
              onPress={pickImage}
            />
            <PrimaryButton
              label="Suggest Category (AI Draft)"
              variant="secondary"
              onPress={handleAiSuggest}
              disabled={description.trim().length < 3 && !imageUri}
            />
            {aiDraft ? (
              <View style={{ backgroundColor: colors.lightBlue, padding: 10, borderRadius: 10, gap: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.navyBlue }}>
                  AI Suggestion: {HAZARD_CATEGORY_LABELS[aiDraft.suggested_category] || aiDraft.suggested_category} ({aiDraft.suggested_severity.toUpperCase()}) • Confidence {Math.round(aiDraft.confidence * 100)}%
                </Text>
                <Text style={{ fontSize: 11, color: colors.navyBlue }}>{aiDraft.note}</Text>
                <PrimaryButton
                  label={aiConfirmed ? 'Confirmed AI Suggestion' : 'Confirm & Apply Suggestion'}
                  variant={aiConfirmed ? 'primary' : 'outline'}
                  onPress={() => {
                    setCategory(aiDraft.suggested_category);
                    setSeverity(aiDraft.suggested_severity);
                    setAiConfirmed(true);
                  }}
                />
              </View>
            ) : null}
            <PrimaryButton
              label="Submit Report"
              onPress={() => submitMutation.mutate()}
              loading={submitMutation.isPending}
              disabled={description.trim().length < 5}
            />
          </Card>
        ) : null}

        {reports.length === 0 ? (
          <EmptyState title="No Active Reports" subtitle="Community hazard reports will appear here with verification status." />
        ) : (
          reports.map((r) => (
            <Card key={r.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{HAZARD_CATEGORY_LABELS[r.category] || r.category}</Text>
                <StatusBadge
                  label={r.verification_status.replace('_', ' ').toUpperCase()}
                  tone={r.is_verified ? 'green' : 'yellow'}
                />
              </View>
              <Text style={styles.body}>{r.description}</Text>
              <Text style={styles.caption}>
                Severity: {r.severity.toUpperCase()} • Confirmations: {r.confirmations_count} • Disputes: {r.disputes_count}
              </Text>
              {r.reporter_id !== user?.id ? (
                <View style={styles.voteRow}>
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      label="Confirm"
                      variant="secondary"
                      onPress={() => voteMutation.mutate({ id: r.id, vote: 'confirm' })}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <PrimaryButton
                      label="Dispute"
                      variant="outline"
                      onPress={() => voteMutation.mutate({ id: r.id, vote: 'dispute' })}
                    />
                  </View>
                </View>
              ) : null}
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
  mapBox: { height: 220, borderRadius: radii.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  card: { gap: spacing.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...typography.h3, color: colors.primaryText },
  body: { ...typography.body, color: colors.primaryText },
  caption: { ...typography.caption, color: colors.secondaryText },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipActive: { backgroundColor: colors.darkForestGreen, borderColor: colors.darkForestGreen },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.primaryText },
  chipTextActive: { color: colors.white },
  voteRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
});
