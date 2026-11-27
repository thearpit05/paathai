import React, { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, EmptyState, ErrorBanner, FormInput, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, radii, spacing, typography } from '@/design-system/tokens';
import { paathaiApi } from '@/services/paathaiApi';

const EXPENSE_CATS = ['fuel', 'public_transit', 'toll', 'parking', 'other'] as const;

export default function BudgetScreen() {
  const qc = useQueryClient();
  const [category, setCategory] = useState<(typeof EXPENSE_CATS)[number]>('public_transit');
  const [description, setDescription] = useState('');
  const [estimated, setEstimated] = useState('');
  const [actual, setActual] = useState('');
  const [budgetInput, setBudgetInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const budgetQuery = useQuery({ queryKey: ['travel-budget'], queryFn: paathaiApi.getBudget });
  const expensesQuery = useQuery({ queryKey: ['travel-expenses'], queryFn: paathaiApi.listExpenses });

  const addMutation = useMutation({
    mutationFn: () =>
      paathaiApi.createExpense({
        category,
        description: description.trim(),
        estimated_cost_inr: estimated ? Number(estimated) : undefined,
        actual_cost_inr: Number(actual),
      }),
    onSuccess: () => {
      setDescription('');
      setEstimated('');
      setActual('');
      setError(null);
      qc.invalidateQueries({ queryKey: ['travel-budget'] });
      qc.invalidateQueries({ queryKey: ['travel-expenses'] });
    },
    onError: (err: unknown) => setError(err instanceof Error ? err.message : 'Unable to save expense'),
  });

  const budgetMutation = useMutation({
    mutationFn: () =>
      paathaiApi.updateBudget({
        period: budgetQuery.data?.period || 'monthly',
        budget_inr: Number(budgetInput),
      }),
    onSuccess: () => {
      setBudgetInput('');
      qc.invalidateQueries({ queryKey: ['travel-budget'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: paathaiApi.deleteExpense,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['travel-budget'] });
      qc.invalidateQueries({ queryKey: ['travel-expenses'] });
    },
  });

  const b = budgetQuery.data;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.heroCard}>
          <Text style={styles.heroLabel}>{(b?.period || 'monthly').toUpperCase()} BUDGET</Text>
          <Text style={styles.heroVal}>INR {b?.active_period_spent_inr ?? 0} / INR {b?.budget_inr ?? 2000}</Text>
          <Text style={styles.heroSub}>Remaining: INR {b?.remaining_inr ?? 0}</Text>
          <Text style={styles.heroSub}>
            Weekly Actual: INR {b?.weekly.actual_inr ?? 0} (Est: INR {b?.weekly.estimated_inr ?? 0})
          </Text>
        </Card>

        {error ? <ErrorBanner message={error} /> : null}

        <Card style={styles.card}>
          <Text style={styles.title}>Log Actual Travel Expense</Text>
          <View style={styles.chips}>
            {EXPENSE_CATS.map((c) => (
              <Pressable key={c} onPress={() => setCategory(c)} style={[styles.chip, category === c && styles.chipActive]}>
                <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c.replace('_', ' ').toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
          <FormInput label="Description" value={description} onChangeText={setDescription} placeholder="Metro card top-up / Fuel / Toll" />
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <FormInput label="Actual Cost (INR)" value={actual} onChangeText={setActual} keyboardType="numeric" placeholder="50" />
            </View>
            <View style={{ flex: 1 }}>
              <FormInput label="Estimated (Optional)" value={estimated} onChangeText={setEstimated} keyboardType="numeric" placeholder="45" />
            </View>
          </View>
          <PrimaryButton
            label="Add Expense"
            onPress={() => addMutation.mutate()}
            loading={addMutation.isPending}
            disabled={!description.trim() || !actual}
          />
        </Card>

        <Card style={styles.card}>
          <Text style={styles.title}>Update Travel Budget</Text>
          <FormInput label="Target Budget (INR)" value={budgetInput} onChangeText={setBudgetInput} keyboardType="numeric" placeholder="2500" />
          <PrimaryButton
            label="Save Budget"
            variant="secondary"
            onPress={() => budgetMutation.mutate()}
            disabled={!budgetInput}
          />
        </Card>

        {(expensesQuery.data || []).length === 0 ? (
          <EmptyState title="No Expenses Recorded" subtitle="Log fuel, transit fares, tolls, or parking above." />
        ) : (
          (expensesQuery.data || []).map((e) => (
            <Card key={e.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <StatusBadge label={e.category.replace('_', ' ').toUpperCase()} tone="blue" />
                <Text style={styles.cost}>INR {e.actual_cost_inr}</Text>
              </View>
              <Text style={styles.bold}>{e.description}</Text>
              {e.estimated_cost_inr !== null && e.estimated_cost_inr !== undefined ? (
                <Text style={styles.muted}>Estimated was INR {e.estimated_cost_inr}</Text>
              ) : null}
              <PrimaryButton label="Delete" variant="outline" onPress={() => deleteMutation.mutate(e.id)} />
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
  heroCard: { backgroundColor: colors.darkForestGreen, gap: 4 },
  heroLabel: { fontSize: 11, fontWeight: '700', color: colors.secondaryGreen, letterSpacing: 1 },
  heroVal: { fontSize: 24, fontWeight: '800', color: colors.white },
  heroSub: { fontSize: 12, color: '#D3E6DC' },
  card: { gap: spacing.sm },
  title: { ...typography.h3, color: colors.primaryText },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipActive: { backgroundColor: colors.darkForestGreen, borderColor: colors.darkForestGreen },
  chipText: { fontSize: 11, fontWeight: '700', color: colors.primaryText },
  chipTextActive: { color: colors.white },
  row: { flexDirection: 'row', gap: spacing.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cost: { fontSize: 16, fontWeight: '800', color: colors.darkForestGreen },
  bold: { fontSize: 14, fontWeight: '700', color: colors.primaryText },
  muted: { ...typography.caption, color: colors.secondaryText },
});
