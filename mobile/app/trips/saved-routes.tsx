import React from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Card, EmptyState, PrimaryButton } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';
import { useTripStore } from '@/store/tripStore';

export default function SavedRoutesScreen() {
  const router = useRouter();
  const { setOrigin, setDestination } = useTripStore();
  const query = useQuery({ queryKey: ['saved-routes'], queryFn: paathaiApi.getSavedRoutes });

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {(query.data || []).length === 0 ? (
          <EmptyState
            title="No Saved Routes Yet"
            subtitle="Plan frequent commutes and save them for one-tap access."
          />
        ) : (
          (query.data || []).map((r) => (
            <Card key={r.id} style={styles.card}>
              <Text style={styles.title}>{r.title}</Text>
              <Text style={styles.sub}>{r.origin_name} → {r.dest_name}</Text>
              <PrimaryButton
                label="Load Route"
                variant="secondary"
                onPress={() => {
                  setOrigin({ name: r.origin_name, latitude: r.origin_lat, longitude: r.origin_lng });
                  setDestination({ name: r.dest_name, latitude: r.dest_lat, longitude: r.dest_lng });
                  router.push('/trips/results');
                }}
              />
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.lg, gap: spacing.md },
  card: { gap: spacing.sm },
  title: { ...typography.h3, color: colors.primaryText },
  sub: { ...typography.caption, color: colors.secondaryText },
});
