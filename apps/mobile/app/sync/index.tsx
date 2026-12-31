import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  Card,
  EmptyState,
  ErrorMessage,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
} from '../../src/components/ui';
import { getOfflineDb } from '../../src/features/offline/db/offline-db';
import { listQueueItems, type SyncQueueRow } from '../../src/features/offline/db/offline-repository';
import { refreshSyncStatus, triggerSync } from '../../src/features/offline/hooks/useOfflineSync';
import { useSyncStore } from '../../src/features/offline/store/sync-store';
import {
  discardFailedQueueItem,
  resolveConflictKeepServer,
} from '../../src/features/offline/sync/sync-engine';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';

export default function SyncCenterScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { palette } = useMobileTheme();

  const isOnline = useSyncStore((s) => s.isOnline);
  const isSyncing = useSyncStore((s) => s.isSyncing);
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const failedCount = useSyncStore((s) => s.failedCount);
  const conflictCount = useSyncStore((s) => s.conflictCount);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const lastSyncError = useSyncStore((s) => s.lastSyncError);
  const localSyncVersion = useSyncStore((s) => s.localSyncVersion);

  const [queueItems, setQueueItems] = useState<SyncQueueRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadQueue = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const db = await getOfflineDb();
      const rows = await listQueueItems(db, user.id);
      setQueueItems(rows);
      await refreshSyncStatus();
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue, localSyncVersion]);

  async function handleKeepMine(item: SyncQueueRow) {
    await triggerSync({ forceOverwriteIds: new Set([item.id]) });
    await loadQueue();
  }

  async function handleKeepServer(item: SyncQueueRow) {
    if (!user?.id) return;
    const db = await getOfflineDb();
    await resolveConflictKeepServer(db, user.id, item);
    useSyncStore.getState().bumpLocalVersion();
    await loadQueue();
  }

  async function handleDiscard(item: SyncQueueRow) {
    if (!user?.id) return;
    const db = await getOfflineDb();
    await discardFailedQueueItem(db, user.id, item);
    useSyncStore.getState().bumpLocalVersion();
    await loadQueue();
  }

  return (
    <ScreenContainer>
      <AppHeader title="Sync & Offline" onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={() => void loadQueue()} />
        }
      >
        <Card>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Status</Text>
          <View style={styles.row}>
            <Text style={[styles.label, { color: palette.textMuted }]}>Connection</Text>
            <Text
              style={[
                styles.value,
                { color: isOnline ? '#10b981' : '#f59e0b' },
              ]}
            >
              {isOnline ? 'Online' : 'Offline'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={[styles.label, { color: palette.textMuted }]}>Pending</Text>
            <Text style={[styles.value, { color: palette.text }]}>{pendingCount}</Text>
          </View>
          <View style={styles.row}>
            <Text style={[styles.label, { color: palette.textMuted }]}>Conflicts / Failed</Text>
            <Text
              style={[
                styles.value,
                { color: conflictCount + failedCount > 0 ? palette.danger : palette.text },
              ]}
            >
              {conflictCount} / {failedCount}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={[styles.label, { color: palette.textMuted }]}>Last Successful Sync</Text>
            <Text style={[styles.value, { color: palette.text }]}>
              {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'Never'}
            </Text>
          </View>
          {lastSyncError ? <ErrorMessage message={lastSyncError} /> : null}
          <View style={styles.btnRow}>
            <PrimaryButton
              label={isSyncing ? 'Syncing...' : 'Sync Now'}
              loading={isSyncing}
              disabled={!isOnline || isSyncing}
              onPress={() => void triggerSync().then(loadQueue)}
              style={{ flex: 1 }}
            />
            {failedCount > 0 ? (
              <SecondaryButton
                label="Retry Failed"
                disabled={!isOnline || isSyncing}
                onPress={() => void triggerSync({ includeFailed: true }).then(loadQueue)}
                style={{ flex: 1 }}
              />
            ) : null}
          </View>
        </Card>

        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Queued Operations ({queueItems.length})
        </Text>

        {queueItems.length === 0 ? (
          <EmptyState
            icon="checkmark-circle-outline"
            title="All caught up"
            description="No pending offline changes or sync conflicts."
          />
        ) : (
          <View style={styles.listGap}>
            {queueItems.map((item) => (
              <Card key={item.id}>
                <View style={styles.row}>
                  <Text style={[styles.opTitle, { color: palette.text }]}>
                    {item.entity_type.toUpperCase()} · {item.operation.toUpperCase()}
                  </Text>
                  <Text
                    style={[
                      styles.statusBadge,
                      {
                        color:
                          item.status === 'conflict' || item.status === 'failed'
                            ? palette.danger
                            : palette.primary,
                      },
                    ]}
                  >
                    {item.status.toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.meta, { color: palette.textMuted }]}>
                  ID: {item.entity_id} · Retries: {item.retry_count}
                </Text>
                {item.last_error ? (
                  <Text style={[styles.errText, { color: palette.danger }]}>
                    {item.last_error}
                  </Text>
                ) : null}

                {item.status === 'conflict' ? (
                  <View style={styles.btnRow}>
                    <PrimaryButton
                      label="Keep Mine"
                      disabled={!isOnline || isSyncing}
                      onPress={() => void handleKeepMine(item)}
                      style={{ flex: 1 }}
                    />
                    <SecondaryButton
                      label="Keep Server"
                      onPress={() => void handleKeepServer(item)}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : item.status === 'failed' ? (
                  <View style={styles.btnRow}>
                    <PrimaryButton
                      label="Retry"
                      disabled={!isOnline || isSyncing}
                      onPress={() =>
                        void triggerSync({ includeFailed: true }).then(loadQueue)
                      }
                      style={{ flex: 1 }}
                    />
                    <SecondaryButton
                      label="Discard"
                      onPress={() => void handleDiscard(item)}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: 14, paddingBottom: 32 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  label: { fontSize: 13 },
  value: { fontSize: 13, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  listGap: { gap: 10 },
  opTitle: { fontSize: 14, fontWeight: '700' },
  statusBadge: { fontSize: 11, fontWeight: '700' },
  meta: { fontSize: 12 },
  errText: { fontSize: 12, lineHeight: 17 },
});
