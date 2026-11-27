import { describe, expect, jest, test, beforeEach } from '@jest/globals';

const memoryStore: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (k in memoryStore ? memoryStore[k] : null),
    setItem: async (k: string, v: string) => {
      memoryStore[k] = v;
    },
    removeItem: async (k: string) => {
      delete memoryStore[k];
    },
  },
}));

jest.mock('@/services/paathaiApi', () => ({
  paathaiApi: {
    syncOfflineBatch: jest.fn(async (events: { client_event_id: string }[]) => ({
      results: events.map((e) => ({ client_event_id: e.client_event_id, status: 'synced', result_id: 'srv-1' })),
    })),
  },
}));

import { enqueueOfflineEvent, flushOfflineQueue, getOfflineQueue } from '../src/services/offlineStore';

describe('Offline Sync Queue', () => {
  beforeEach(() => {
    for (const k of Object.keys(memoryStore)) delete memoryStore[k];
  });

  test('queues offline events and deduplicates same client_event_id', async () => {
    await enqueueOfflineEvent('hazard_report', { category: 'pothole', latitude: 12.9, longitude: 77.5 }, 'evt-1');
    await enqueueOfflineEvent('hazard_report', { category: 'pothole', latitude: 12.9, longitude: 77.5 }, 'evt-1');
    const q = await getOfflineQueue();
    expect(q).toHaveLength(1);
    expect(q[0].sync_state).toBe('queued_offline');
  });

  test('flushes synced items cleanly when connectivity returns', async () => {
    await enqueueOfflineEvent('expense', { category: 'fuel', actual_cost_inr: 100 }, 'evt-exp-1');
    const res = await flushOfflineQueue();
    expect(res.syncedCount).toBe(1);
    expect(res.remainingCount).toBe(0);
    expect(await getOfflineQueue()).toHaveLength(0);
  });
});
