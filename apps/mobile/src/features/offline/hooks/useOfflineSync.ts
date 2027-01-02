import * as Network from 'expo-network';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { apiClient } from '../../../lib/api';
import { mobileQueryClient } from '../../../lib/query-client';
import { useAuthStore } from '../../../store/auth';
import { getOfflineDb } from '../db/offline-db';
import { getQueueCounts, getSyncMeta } from '../db/offline-repository';
import { useSyncStore } from '../store/sync-store';
import {
  logSyncTiming,
  processSyncQueue,
  type SyncCycleResult,
} from '../sync/sync-engine';

let inFlightSync: Promise<SyncCycleResult | null> | null = null;

export async function refreshSyncStatus(): Promise<void> {
  const userId = useAuthStore.getState().user?.id;
  if (!userId) return;
  try {
    const db = await getOfflineDb();
    const [counts, lastSyncedAt] = await Promise.all([
      getQueueCounts(db, userId),
      getSyncMeta(db, `last_successful_sync_at:${userId}`),
    ]);
    const store = useSyncStore.getState();
    store.setCounts(counts);
    store.setLastSyncedAt(lastSyncedAt);
  } catch {
    // Ignore SQLite read errors during teardown
  }
}

export async function triggerSync(options?: {
  includeFailed?: boolean;
  forceOverwriteIds?: Set<string>;
}): Promise<SyncCycleResult | null> {
  if (inFlightSync) {
    return inFlightSync;
  }

  const userId = useAuthStore.getState().user?.id;
  const isAuthenticated = useAuthStore.getState().status === 'authenticated';
  if (!userId || !isAuthenticated) {
    return null;
  }

  const store = useSyncStore.getState();
  if (!store.isOnline) {
    return null;
  }

  inFlightSync = (async () => {
    store.setSyncing(true);
    store.setLastSyncError(null);
    try {
      const db = await getOfflineDb();
      const result = await processSyncQueue({
        db,
        userId,
        client: apiClient,
        isOnline: useSyncStore.getState().isOnline,
        includeFailed: options?.includeFailed,
        forceOverwriteIds: options?.forceOverwriteIds,
      });

      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();

      if (result.succeeded > 0) {
        const invStart = Date.now();
        for (const entityType of result.syncedEntityTypes) {
          if (entityType === 'task') {
            void mobileQueryClient.invalidateQueries({ queryKey: ['tasks'] });
          } else if (entityType === 'folder') {
            void mobileQueryClient.invalidateQueries({ queryKey: ['folders'] });
          } else if (entityType === 'tag') {
            void mobileQueryClient.invalidateQueries({ queryKey: ['tags'] });
          } else if (entityType === 'note') {
            void mobileQueryClient.invalidateQueries({ queryKey: ['notes'] });
          }
        }
        logSyncTiming('invalidate_queries', {
          types: result.syncedEntityTypes.join(','),
          durationMs: Date.now() - invStart,
        });
      }

      if (result.stoppedOnAuthError) {
        store.setLastSyncError('Session expired. Sign in again to sync.');
      } else if (result.conflicts > 0) {
        store.setLastSyncError(
          `${result.conflicts} sync conflict${result.conflicts === 1 ? '' : 's'} need your review.`,
        );
      } else if (result.failed > 0) {
        store.setLastSyncError(
          `${result.failed} item${result.failed === 1 ? '' : 's'} failed to sync.`,
        );
      }

      return result;
    } catch (err) {
      store.setLastSyncError(err instanceof Error ? err.message : 'Sync failed');
      return null;
    } finally {
      store.setSyncing(false);
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}

export function useNetworkAndSyncBridge() {
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?.id);

  useEffect(() => {
    let mounted = true;

    async function checkAndSetNetwork() {
      try {
        const net = await Network.getNetworkStateAsync();
        if (!mounted) return;
        const online = Boolean(net.isConnected && net.isInternetReachable !== false);
        const prevOnline = useSyncStore.getState().isOnline;
        useSyncStore.getState().setOnline(online);
        if (online && !prevOnline && useAuthStore.getState().status === 'authenticated') {
          void triggerSync();
        }
      } catch {
        // Keep current assumption if Network module unavailable
      }
    }

    void checkAndSetNetwork();

    const netSub = Network.addNetworkStateListener((net) => {
      const online = Boolean(net.isConnected && net.isInternetReachable !== false);
      const prevOnline = useSyncStore.getState().isOnline;
      useSyncStore.getState().setOnline(online);
      if (online && !prevOnline && useAuthStore.getState().status === 'authenticated') {
        void triggerSync();
      }
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkAndSetNetwork().then(() => {
          if (
            useSyncStore.getState().isOnline &&
            useAuthStore.getState().status === 'authenticated'
          ) {
            void triggerSync();
          }
        });
      }
    });

    return () => {
      mounted = false;
      netSub.remove();
      appSub.remove();
    };
  }, []);

  useEffect(() => {
    if (status === 'authenticated' && userId) {
      void refreshSyncStatus().then(() => {
        if (useSyncStore.getState().isOnline) {
          void triggerSync();
        }
      });
    }
  }, [status, userId]);
}
