import React from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Card, EmptyState, StatusBadge } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';

export default function NotificationsScreen() {
  const query = useQuery({ queryKey: ['notifications'], queryFn: paathaiApi.listNotifications });
  const items = query.data || [];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {items.length === 0 ? (
          <EmptyState title="All Caught Up" subtitle="Trip, safety, and verification alerts appear here." />
        ) : (
          items.map((n) => (
            <Card key={n.id} style={styles.card}>
              <StatusBadge label={n.category.toUpperCase()} tone={n.category === 'safety' ? 'red' : 'green'} />
              <Text style={styles.title}>{n.title}</Text>
              <Text style={styles.body}>{n.body}</Text>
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
  card: { gap: 6 },
  title: { ...typography.h3, color: colors.primaryText },
  body: { ...typography.body, color: colors.secondaryText },
});
