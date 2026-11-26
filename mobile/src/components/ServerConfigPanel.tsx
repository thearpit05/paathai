import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, FormInput, PrimaryButton } from '@/design-system/components';
import { colors, spacing, typography } from '@/design-system/tokens';
import { checkBackendHealth, getApiBaseUrl, setApiBaseUrl } from '@/services/apiClient';

export function ServerConfigPanel({ onClose }: { onClose?: () => void }) {
  const [url, setUrl] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusOk, setStatusOk] = useState<boolean | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    getApiBaseUrl().then(setUrl);
  }, []);

  const handleSaveAndTest = async () => {
    setTesting(true);
    setStatusMsg(null);
    try {
      const normalized = await setApiBaseUrl(url);
      setUrl(normalized);
      const res = await checkBackendHealth(normalized);
      setStatusOk(res.ok);
      setStatusMsg(res.ok ? `Connected: ${res.message}` : res.message);
    } finally {
      setTesting(false);
    }
  };

  const handleReset = async () => {
    const def = await setApiBaseUrl(null);
    setUrl(def);
    setStatusOk(null);
    setStatusMsg(`Reset to build default (${def})`);
  };

  return (
    <Card style={styles.card}>
      <Text style={styles.title}>Backend Server URL</Text>
      <Text style={styles.sub}>
        Use your Render HTTPS URL (for you & friends), Cloudflare Tunnel URL, or laptop hotspot IP (e.g. http://192.168.x.x:5000/api/v1).
      </Text>
      <FormInput
        label="API Base URL"
        value={url}
        onChangeText={setUrl}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://paathai-api.onrender.com/api/v1"
      />
      {statusMsg ? (
        <Text style={[styles.status, { color: statusOk ? colors.success : colors.danger }]}>
          {statusMsg}
        </Text>
      ) : null}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <PrimaryButton label="Save & Test" onPress={handleSaveAndTest} loading={testing} />
        </View>
        <View style={{ flex: 1 }}>
          <PrimaryButton label="Reset Default" variant="outline" onPress={handleReset} />
        </View>
      </View>
      {onClose ? <PrimaryButton label="Done" variant="secondary" onPress={onClose} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, marginVertical: spacing.md },
  title: { ...typography.h3, color: colors.primaryText },
  sub: { ...typography.caption, color: colors.secondaryText, lineHeight: 17 },
  status: { fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.sm },
});
