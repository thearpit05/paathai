import React, { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card, ErrorBanner, PrimaryButton } from '@/design-system/components';
import { TRANSPORT_MODE_LABELS } from '@/constants/config';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useAuthStore } from '@/store/authStore';
import { TransportMode } from '@/types/api';

const MODES: TransportMode[] = ['walking', 'cycling', 'public_transit', 'two_wheeler', 'car'];

export default function TransportPreferencesScreen() {
  const router = useRouter();
  const { preferences, refreshProfile } = useAuthStore();
  const [selectedModes, setSelectedModes] = useState<TransportMode[]>(
    preferences?.preferred_modes || ['walking', 'cycling', 'public_transit']
  );
  const [prioritizeSafety, setPrioritizeSafety] = useState(preferences?.prioritize_safety ?? true);
  const [prioritizeLowCarbon, setPrioritizeLowCarbon] = useState(preferences?.prioritize_low_carbon ?? true);
  const [avoidPoorLighting, setAvoidPoorLighting] = useState(preferences?.avoid_poor_lighting ?? true);
  const [avoidStairs, setAvoidStairs] = useState(preferences?.avoid_stairs ?? false);
  const [wheelchairFriendly, setWheelchairFriendly] = useState(preferences?.wheelchair_friendly ?? false);
  const [preferAccessibleTransit, setPreferAccessibleTransit] = useState(preferences?.prefer_accessible_transit ?? false);
  const [preferFootpaths, setPreferFootpaths] = useState(preferences?.prefer_footpaths ?? false);
  const [reduceWalking, setReduceWalking] = useState(preferences?.reduce_walking ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleMode = (m: TransportMode) => {
    setSelectedModes((prev) =>
      prev.includes(m) ? (prev.length > 1 ? prev.filter((x) => x !== m) : prev) : [...prev, m]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await paathaiApi.updatePreferences({
        preferred_modes: selectedModes,
        prioritize_safety: prioritizeSafety,
        prioritize_low_carbon: prioritizeLowCarbon,
        avoid_poor_lighting: avoidPoorLighting,
        avoid_stairs: avoidStairs,
        wheelchair_friendly: wheelchairFriendly,
        prefer_accessible_transit: preferAccessibleTransit,
        prefer_footpaths: preferFootpaths,
        reduce_walking: reduceWalking,
      });
      await refreshProfile();
      router.back();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {error ? <ErrorBanner message={error} /> : null}
        <Card style={styles.card}>
          <Text style={styles.title}>Preferred Transport Modes</Text>
          <View style={styles.chips}>
            {MODES.map((m) => {
              const active = selectedModes.includes(m);
              return (
                <Pressable
                  key={m}
                  onPress={() => toggleMode(m)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {TRANSPORT_MODE_LABELS[m]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.title}>Route Weighting</Text>
          <View style={styles.switchRow}>
            <Text style={styles.label}>Prioritize Safer Corridors</Text>
            <Switch value={prioritizeSafety} onValueChange={setPrioritizeSafety} trackColor={{ true: colors.primaryGreen }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.label}>Prioritize Low-Carbon Modes</Text>
            <Switch value={prioritizeLowCarbon} onValueChange={setPrioritizeLowCarbon} trackColor={{ true: colors.primaryGreen }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.label}>Flag Poorly Lit Roads</Text>
            <Switch value={avoidPoorLighting} onValueChange={setAvoidPoorLighting} trackColor={{ true: colors.primaryGreen }} />
          </View>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.title}>Accessibility Preferences</Text>
          <Text style={{ ...typography.caption, color: colors.secondaryText }}>
            When map accessibility metadata is missing, PAATHAI clearly displays data availability instead of guessing.
          </Text>
          <View style={styles.switchRow}>
            <Text style={styles.label}>Avoid Stairs</Text>
            <Switch value={avoidStairs} onValueChange={setAvoidStairs} trackColor={{ true: colors.primaryGreen }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.label}>Wheelchair-Friendly Routes</Text>
            <Switch value={wheelchairFriendly} onValueChange={setWheelchairFriendly} trackColor={{ true: colors.primaryGreen }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.label}>Prefer Accessible Public Transit</Text>
            <Switch value={preferAccessibleTransit} onValueChange={setPreferAccessibleTransit} trackColor={{ true: colors.primaryGreen }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.label}>Prefer Better Footpath Coverage</Text>
            <Switch value={preferFootpaths} onValueChange={setPreferFootpaths} trackColor={{ true: colors.primaryGreen }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.label}>Reduce Difficult Walking Sections</Text>
            <Switch value={reduceWalking} onValueChange={setReduceWalking} trackColor={{ true: colors.primaryGreen }} />
          </View>
        </Card>

        <PrimaryButton label="Save Preferences" onPress={handleSave} loading={saving} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.lg },
  card: { gap: spacing.md },
  title: { ...typography.h3, color: colors.primaryText },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipActive: { backgroundColor: colors.darkForestGreen, borderColor: colors.darkForestGreen },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.primaryText },
  chipTextActive: { color: colors.white },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  label: { ...typography.body, color: colors.primaryText },
});
