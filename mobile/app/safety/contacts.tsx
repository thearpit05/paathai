import React, { useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, EmptyState, ErrorBanner, FormInput, PrimaryButton, StatusBadge } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { cacheTrustedContacts } from '@/services/offlineStore';
import { paathaiApi } from '@/services/paathaiApi';
import { trustedContactSchema } from '@/validation/schemas';

export default function TrustedContactsScreen() {
  const qc = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);
  const contactsQuery = useQuery({
    queryKey: ['trusted-contacts'],
    queryFn: async () => {
      const list = await paathaiApi.listContacts();
      await cacheTrustedContacts(list).catch(() => {});
      return list;
    },
  });

  const { control, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(trustedContactSchema),
    defaultValues: { name: '', phone_number: '', relationship: '', email: '' },
  });

  const addMutation = useMutation({
    mutationFn: (vals: { name: string; phone_number: string; relationship: string; email?: string }) =>
      paathaiApi.addContact({
        name: vals.name,
        phone_number: vals.phone_number,
        relationship: vals.relationship,
        email: vals.email || undefined,
        is_primary: (contactsQuery.data?.length || 0) === 0,
        notify_on_sos: true,
        notify_on_journey_start: true,
      }),
    onSuccess: () => {
      reset();
      setServerError(null);
      qc.invalidateQueries({ queryKey: ['trusted-contacts'] });
    },
    onError: (err: unknown) => {
      setServerError(err instanceof Error ? err.message : 'Unable to add contact');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: paathaiApi.deleteContact,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trusted-contacts'] }),
  });

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {serverError ? <ErrorBanner message={serverError} /> : null}

        <Card style={styles.card}>
          <Text style={styles.title}>Add Trusted Contact (Max 5)</Text>
          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, value } }) => (
              <FormInput label="Full Name" value={value} onChangeText={onChange} placeholder="Meera Nair" error={errors.name?.message} />
            )}
          />
          <Controller
            control={control}
            name="phone_number"
            render={({ field: { onChange, value } }) => (
              <FormInput label="Phone Number" value={value} onChangeText={onChange} keyboardType="phone-pad" placeholder="+91 98765 43210" error={errors.phone_number?.message} />
            )}
          />
          <Controller
            control={control}
            name="relationship"
            render={({ field: { onChange, value } }) => (
              <FormInput label="Relationship" value={value} onChangeText={onChange} placeholder="Sister / Friend / Parent" error={errors.relationship?.message} />
            )}
          />
          <PrimaryButton
            label="Save Trusted Contact"
            onPress={handleSubmit((v) => addMutation.mutate(v))}
            loading={addMutation.isPending}
          />
        </Card>

        {(contactsQuery.data || []).length === 0 ? (
          <EmptyState
            title="No Trusted Contacts Yet"
            subtitle="Add up to 5 trusted people to receive live journey links and SOS alerts."
          />
        ) : (
          (contactsQuery.data || []).map((c) => (
            <Card key={c.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.contactName}>{c.name}</Text>
                  <Text style={styles.sub}>{c.relationship} • {c.phone_number}</Text>
                </View>
                {c.is_primary ? <StatusBadge label="Primary" tone="green" /> : null}
              </View>
              <PrimaryButton
                label="Remove Contact"
                variant="outline"
                onPress={() => deleteMutation.mutate(c.id)}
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
  scroll: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  card: { gap: spacing.sm },
  title: { ...typography.h3, color: colors.primaryText },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  contactName: { ...typography.h3, color: colors.primaryText },
  sub: { ...typography.caption, color: colors.secondaryText },
});
