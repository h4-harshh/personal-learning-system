import { DEFAULT_REVISION_SCHEDULE_INTERVALS } from '@pls/config';
import { type Href, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import {
  Card,
  ConfirmationDialog,
  ErrorMessage,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  TextInputField,
} from '../../src/components/ui';
import { mobileEnv } from '../../src/config/env';
import {
  cancelAllManagedRevisionNotifications,
  getRevisionNotificationPermission,
  requestRevisionNotificationPermission,
  type NotificationPermissionState,
} from '../../src/features/notifications/revision-notifications';
import { useUpdatePreferences } from '../../src/features/revisions/hooks/useRevisions';
import { parseRevisionIntervalsInput } from '../../src/features/revisions/utils/revision-helpers';
import { getOfflineDb } from '../../src/features/offline/db/offline-db';
import { clearUserOfflineData } from '../../src/features/offline/db/offline-repository';
import { useSyncStore } from '../../src/features/offline/store/sync-store';
import { logoutMobileSession } from '../../src/lib/api';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';

export default function SettingsTabScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { palette } = useMobileTheme();
  const updatePreferences = useUpdatePreferences();
  const isOnline = useSyncStore((s) => s.isOnline);
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const failedCount = useSyncStore((s) => s.failedCount);
  const conflictCount = useSyncStore((s) => s.conflictCount);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const unsyncedCount = pendingCount + failedCount + conflictCount;

  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [intervalsText, setIntervalsText] = useState(
    (user?.preferences.revisionIntervals ?? DEFAULT_REVISION_SCHEDULE_INTERVALS).join(', '),
  );
  const [intervalsError, setIntervalsError] = useState<string | null>(null);
  const [prefsSavedMsg, setPrefsSavedMsg] = useState<string | null>(null);
  const [permissionState, setPermissionState] =
    useState<NotificationPermissionState>('undetermined');

  useEffect(() => {
    if (user?.preferences.revisionIntervals) {
      setIntervalsText(user.preferences.revisionIntervals.join(', '));
    }
  }, [user?.preferences.revisionIntervals]);

  useEffect(() => {
    void getRevisionNotificationPermission().then(setPermissionState);
  }, []);

  async function handleSaveIntervals() {
    setIntervalsError(null);
    setPrefsSavedMsg(null);
    const parsed = parseRevisionIntervalsInput(intervalsText);
    if (!parsed.ok) {
      setIntervalsError(parsed.error);
      return;
    }
    await updatePreferences.mutateAsync({ revisionIntervals: parsed.intervals });
    setIntervalsText(parsed.intervals.join(', '));
    setPrefsSavedMsg('Revision intervals saved.');
  }

  async function handleResetDefaultIntervals() {
    setIntervalsError(null);
    setPrefsSavedMsg(null);
    const defaults = [...DEFAULT_REVISION_SCHEDULE_INTERVALS];
    await updatePreferences.mutateAsync({ revisionIntervals: defaults });
    setIntervalsText(defaults.join(', '));
    setPrefsSavedMsg('Reset to default intervals (1, 3, 7, 28, 90).');
  }

  async function handleToggleNotifications(nextValue: boolean) {
    setPrefsSavedMsg(null);
    if (nextValue) {
      const status = await requestRevisionNotificationPermission();
      setPermissionState(status);
      if (status !== 'granted') {
        setPrefsSavedMsg(
          'Notification permission was not granted. You can enable it in Android system settings.',
        );
      }
    } else {
      await cancelAllManagedRevisionNotifications();
    }
    await updatePreferences.mutateAsync({ notificationsEnabled: nextValue });
  }

  async function handleRequestPermission() {
    const status = await requestRevisionNotificationPermission();
    setPermissionState(status);
  }

  async function performLogout() {
    setConfirmLogoutOpen(false);
    setLoggingOut(true);
    try {
      await cancelAllManagedRevisionNotifications();
      if (user?.id) {
        try {
          const db = await getOfflineDb();
          await clearUserOfflineData(db, user.id);
        } catch {
          // Ignore cleanup errors on logout
        }
      }
      await logoutMobileSession();
    } finally {
      setLoggingOut(false);
    }
  }

  function handleLogoutPress() {
    if (unsyncedCount > 0) {
      setConfirmLogoutOpen(true);
      return;
    }
    void performLogout();
  }

  return (
    <ScreenContainer scrollable contentStyle={styles.container}>
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Account</Text>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>Name</Text>
          <Text style={[styles.value, { color: palette.text }]}>{user?.name ?? '—'}</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>Email</Text>
          <Text style={[styles.value, { color: palette.text }]}>{user?.email ?? '—'}</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>Timezone</Text>
          <Text style={[styles.value, { color: palette.text }]}>
            {user?.preferences.timezone ?? 'UTC'}
          </Text>
        </View>
      </Card>

      {/* Revision Intervals */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Revision Intervals (Days)
        </Text>
        <Text style={[styles.helper, { color: palette.textMuted }]}>
          Comma-separated positive integers (1–365). Default: 1, 3, 7, 28, 90.
        </Text>
        <TextInputField
          label="Intervals"
          value={intervalsText}
          onChangeText={setIntervalsText}
          placeholder="1, 3, 7, 28, 90"
        />
        {intervalsError ? <ErrorMessage message={intervalsError} /> : null}
        {prefsSavedMsg ? (
          <Text style={[styles.successText, { color: '#10b981' }]}>
            {prefsSavedMsg}
          </Text>
        ) : null}
        <View style={styles.btnRow}>
          <SecondaryButton
            label="Reset Default"
            disabled={updatePreferences.isPending}
            onPress={() => void handleResetDefaultIntervals()}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            label="Save Intervals"
            loading={updatePreferences.isPending}
            disabled={updatePreferences.isPending}
            onPress={() => void handleSaveIntervals()}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      {/* Local Revision Notifications */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Revision Reminders (Android)
        </Text>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>
            Enable local reminders
          </Text>
          <Switch
            value={user?.preferences.notificationsEnabled ?? false}
            onValueChange={(val) => void handleToggleNotifications(val)}
            disabled={updatePreferences.isPending}
          />
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>
            Permission status
          </Text>
          <Text style={[styles.value, { color: palette.text }]}>
            {permissionState === 'granted'
              ? 'Granted'
              : permissionState === 'denied'
                ? 'Denied'
                : 'Not requested'}
          </Text>
        </View>
        {permissionState !== 'granted' ? (
          <SecondaryButton
            label="Request Notification Permission"
            onPress={() => void handleRequestPermission()}
          />
        ) : null}
        <Text style={[styles.helper, { color: palette.textMuted }]}>
          Local reminders are scheduled on-device using your timezone. On Android 13+,
          Expo Go has limited notification support; use an Android development build for
          full notification testing.
        </Text>
      </Card>

      {/* Offline & Sync */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Offline & Sync
        </Text>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>Status</Text>
          <Text style={[styles.value, { color: isOnline ? '#10b981' : '#f59e0b' }]}>
            {isOnline ? 'Online' : 'Offline'} · {pendingCount} pending
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>Last Synced</Text>
          <Text style={[styles.value, { color: palette.text }]}>
            {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'Never'}
          </Text>
        </View>
        <SecondaryButton
          label="Open Sync Center"
          onPress={() => router.push('/sync' as Href)}
        />
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Connection</Text>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>Environment</Text>
          <Text style={[styles.value, { color: palette.text }]}>
            {mobileEnv.isDev ? 'Development' : 'Production'}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>API URL</Text>
          <Text style={[styles.value, { color: palette.text }]} numberOfLines={1}>
            {mobileEnv.apiBaseUrl}
          </Text>
        </View>
      </Card>

      <PrimaryButton
        label="Sign Out"
        danger
        loading={loggingOut}
        disabled={loggingOut}
        onPress={handleLogoutPress}
      />

      <ConfirmationDialog
        visible={confirmLogoutOpen}
        title="Unsynced Offline Changes"
        description={`You have ${unsyncedCount} unsynced offline change${unsyncedCount === 1 ? '' : 's'}. Signing out now will permanently discard them.`}
        confirmLabel="Sign Out & Discard"
        loading={loggingOut}
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={() => void performLogout()}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  helper: {
    fontSize: 12,
    lineHeight: 17,
  },
  successText: {
    fontSize: 12,
    fontWeight: '600',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  label: {
    fontSize: 13,
  },
  value: {
    fontSize: 14,
    fontWeight: '500',
    flexShrink: 1,
    textAlign: 'right',
  },
});
