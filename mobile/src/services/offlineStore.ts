import AsyncStorage from '@react-native-async-storage/async-storage';
import { paathaiApi } from '@/services/paathaiApi';
import { RouteAlternative, TripRecord, TrustedContact } from '@/types/api';

const CACHE_CONTACTS_KEY = 'paathai_offline_contacts';
const CACHE_LAST_ROUTE_KEY = 'paathai_offline_last_route';
const CACHE_LAST_TRIP_KEY = 'paathai_offline_last_trip';
const OFFLINE_QUEUE_KEY = 'paathai_offline_sync_queue';

export interface OfflineQueuedEvent {
  client_event_id: string;
  event_type: 'hazard_report' | 'trip_event' | 'expense';
  payload: Record<string, unknown>;
  created_at: string;
  sync_state: 'queued_offline' | 'failed';
}

export async function cacheTrustedContacts(contacts: TrustedContact[]): Promise<void> {
  await AsyncStorage.setItem(CACHE_CONTACTS_KEY, JSON.stringify(contacts));
}

export async function getCachedTrustedContacts(): Promise<TrustedContact[]> {
  const raw = await AsyncStorage.getItem(CACHE_CONTACTS_KEY);
  return raw ? (JSON.parse(raw) as TrustedContact[]) : [];
}

export async function cacheLastRoute(route: RouteAlternative, originName: string, destName: string): Promise<void> {
  await AsyncStorage.setItem(
    CACHE_LAST_ROUTE_KEY,
    JSON.stringify({ route, originName, destName, cached_at: new Date().toISOString() })
  );
}

export async function getCachedLastRoute(): Promise<{
  route: RouteAlternative;
  originName: string;
  destName: string;
  cached_at: string;
} | null> {
  const raw = await AsyncStorage.getItem(CACHE_LAST_ROUTE_KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function cacheLastTrip(trip: TripRecord): Promise<void> {
  await AsyncStorage.setItem(CACHE_LAST_TRIP_KEY, JSON.stringify(trip));
}

export async function getCachedLastTrip(): Promise<TripRecord | null> {
  const raw = await AsyncStorage.getItem(CACHE_LAST_TRIP_KEY);
  return raw ? (JSON.parse(raw) as TripRecord) : null;
}

export async function getOfflineQueue(): Promise<OfflineQueuedEvent[]> {
  const raw = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
  return raw ? (JSON.parse(raw) as OfflineQueuedEvent[]) : [];
}

export async function enqueueOfflineEvent(
  eventType: OfflineQueuedEvent['event_type'],
  payload: Record<string, unknown>,
  clientEventId?: string
): Promise<OfflineQueuedEvent> {
  const queue = await getOfflineQueue();
  const id = clientEventId || `offline-${eventType}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  if (queue.some((item) => item.client_event_id === id)) {
    return queue.find((item) => item.client_event_id === id)!;
  }
  const entry: OfflineQueuedEvent = {
    client_event_id: id,
    event_type: eventType,
    payload,
    created_at: new Date().toISOString(),
    sync_state: 'queued_offline',
  };
  queue.push(entry);
  await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  return entry;
}

export async function flushOfflineQueue(): Promise<{ syncedCount: number; remainingCount: number }> {
  const queue = await getOfflineQueue();
  if (queue.length === 0) {
    return { syncedCount: 0, remainingCount: 0 };
  }
  const res = await paathaiApi.syncOfflineBatch(
    queue.map((q) => ({
      client_event_id: q.client_event_id,
      event_type: q.event_type,
      payload: q.payload,
    }))
  );
  const doneIds = new Set(
    res.results
      .filter((r) => r.status === 'synced' || r.status === 'already_synced')
      .map((r) => r.client_event_id)
  );
  const remaining = queue.filter((q) => !doneIds.has(q.client_event_id));
  await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  return { syncedCount: doneIds.size, remainingCount: remaining.length };
}
