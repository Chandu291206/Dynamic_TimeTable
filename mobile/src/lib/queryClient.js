/**
 * React Query client + AsyncStorage persister.
 * Only queries marked `meta: { persist: true }` (saved class timetable, faculty schedule, class list)
 * are written to disk, so they open offline. Everything else is memory-only.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient, focusManager, onlineManager } from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';

export const PERSIST_MAX_AGE = 1000 * 60 * 60 * 24 * 14; // 14 days
export const PERSIST_KEY = 'tt_query_cache_v1';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      gcTime: PERSIST_MAX_AGE,
      retry: (failureCount, error) => {
        if (error?.status && error.status >= 400 && error.status < 500) return false;
        return failureCount < 2;
      },
      networkMode: 'offlineFirst',
    },
    mutations: { networkMode: 'online' },
  },
});

export const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: PERSIST_KEY, throttleTime: 1000 });

export const persistOptions = {
  persister,
  maxAge: PERSIST_MAX_AGE,
  buster: 'v1',
  dehydrateOptions: {
    shouldDehydrateQuery: (query) => query.state.status === 'success' && query.meta?.persist === true,
  },
};

// Online status from NetInfo; refetch on app foreground.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(state.isConnected !== false && state.isInternetReachable !== false))
);

AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));

/** Wipe in-memory and persisted cache (logout). */
export async function clearQueryCache() {
  queryClient.clear();
  try {
    await persister.removeClient();
  } catch {
    // ignore
  }
}
