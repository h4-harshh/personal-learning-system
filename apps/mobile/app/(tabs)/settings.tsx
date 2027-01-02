import { ApiClientError } from '@pls/api-client';
import { DEFAULT_REVISION_SCHEDULE_INTERVALS } from '@pls/config';
import type { ThemePreference } from '@pls/shared-types';
import { type Href, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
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
import { getOfflineDb } from '../../src/features/offline/db/offline-db';
import { clearUserOfflineData } from '../../src/features/offline/db/offline-repository';
import { useSyncStore } from '../../src/features/offline/store/sync-store';
import { parseRevisionIntervalsInput } from '../../src/features/revisions/utils/revision-helpers';
import { TimezonePickerModal } from '../../src/features/settings/components/TimezonePickerModal';
import {
  useUpdateProfile,
  useUpdateUserPreferences,
} from '../../src/features/settings/hooks/useSettings';
import {
  isValidIanaTimeZone,
  validateDailySummaryTime,
  validateProfileName,
} from '../../src/features/settings/utils/settings-helpers';
import { logoutMobileSession } from '../../src/lib/api';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsTabScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { palette } = useMobileTheme();
  const updateProfile = useUpdateProfile();
  const updatePreferences = useUpdateUserPreferences();

  const isOnline = useSyncStore((s) => s.isOnline);
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const failedCount = useSyncStore((s) => s.failedCount);
  const conflictCount = useSyncStore((s) => s.conflictCount);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const unsyncedCount = pendingCount + failedCount + conflictCount;

  // Profile state
  const [nameInput, setNameInput] = useState(user?.name ?? '');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  // Appearance & Timezone state
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [timezoneModalOpen, setTimezoneModalOpen] = useState(false);
  const [timezoneError, setTimezoneError] = useState<string | null>(null);
  const [timezoneSavedMsg, setTimezoneSavedMsg] = useState<string | null>(null);

  // Notifications & Daily Summary state
  const [permissionState, setPermissionState] =
    useState<NotificationPermissionState>('undetermined');
  const [summaryTimeInput, setSummaryTimeInput] = useState(
    user?.preferences.dailySummaryTime ?? '09:00',
  );
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summarySavedMsg, setSummarySavedMsg] = useState<string | null>(null);

  // Revision intervals state
  const [intervalsText, setIntervalsText] = useState(
    (user?.preferences.revisionIntervals ?? DEFAULT_REVISION_SCHEDULE_INTERVALS).join(', '),
  );
  const [intervalsError, setIntervalsError] = useState<string | null>(null);
  const [intervalsSavedMsg, setIntervalsSavedMsg] = useState<string | null>(null);

  // Logout state
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  useEffect(() => {
    if (user?.name !== undefined) {
      setNameInput(user.name);
    }
  }, [user?.name]);

  useEffect(() => {
    if (user?.preferences.dailySummaryTime) {
      setSummaryTimeInput(user.preferences.dailySummaryTime);
    }
  }, [user?.preferences.dailySummaryTime]);

  useEffect(() => {
    if (user?.preferences.revisionIntervals) {
      setIntervalsText(user.preferences.revisionIntervals.join(', '));
    }
  }, [user?.preferences.revisionIntervals]);

  useEffect(() => {
    void getRevisionNotificationPermission().then(setPermissionState);
  }, []);

  function extractApiError(err: unknown, fallback: string): string {
    return err instanceof ApiClientError || err instanceof Error ? err.message : fallback;
  }

  async function handleSaveProfile() {
    setProfileError(null);
    setProfileSavedMsg(null);
    const parsed = validateProfileName(nameInput);
    if (!parsed.ok) {
      setProfileError(parsed.error);
      return;
    }
    try {
      const updated = await updateProfile.mutateAsync({ name: parsed.name });
      setNameInput(updated.name);
      setProfileSavedMsg('Profile name updated.');
    } catch (err) {
      setProfileError(extractApiError(err, 'Failed to update profile name.'));
    }
  }

  async function handleSelectTheme(nextTheme: ThemePreference) {
    setAppearanceError(null);
    try {
      await updatePreferences.mutateAsync({ theme: nextTheme });
    } catch (err) {
      setAppearanceError(extractApiError(err, 'Failed to update theme preference.'));
    }
  }

  async function handleSelectTimeZone(nextTz: string) {
    setTimezoneError(null);
    setTimezoneSavedMsg(null);
    if (!isValidIanaTimeZone(nextTz)) {
      setTimezoneError('Invalid IANA timezone selected.');
      return;
    }
    try {
      await updatePreferences.mutateAsync({ timezone: nextTz });
      setTimezoneModalOpen(false);
      setTimezoneSavedMsg(`Timezone updated to ${nextTz}.`);
    } catch (err) {
      setTimezoneError(extractApiError(err, 'Failed to update timezone.'));
    }
  }

  async function handleToggleNotifications(nextValue: boolean) {
    setSummaryError(null);
    setSummarySavedMsg(null);
    if (nextValue) {
      const status = await requestRevisionNotificationPermission();
      setPermissionState(status);
      if (status !== 'granted') {
        setSummarySavedMsg(
          'Notification permission was not granted. You can enable it in Android system settings.',
        );
      }
    } else {
      await cancelAllManagedRevisionNotifications();
    }
    try {
      await updatePreferences.mutateAsync({ notificationsEnabled: nextValue });
    } catch (err) {
      setSummaryError(extractApiError(err, 'Failed to update notification setting.'));
    }
  }

  async function handleToggleDailySummary(nextValue: boolean) {
    setSummaryError(null);
    setSummarySavedMsg(null);
    try {
      await updatePreferences.mutateAsync({ dailySummaryEnabled: nextValue });
      setSummarySavedMsg(nextValue ? 'Daily summary enabled.' : 'Daily summary disabled.');
    } catch (err) {
      setSummaryError(extractApiError(err, 'Failed to update daily summary setting.'));
    }
  }

  async function handleSaveDailySummaryTime() {
    setSummaryError(null);
    setSummarySavedMsg(null);
    const parsed = validateDailySummaryTime(summaryTimeInput);
    if (!parsed.ok) {
      setSummaryError(parsed.error);
      return;
    }
    try {
      await updatePreferences.mutateAsync({ dailySummaryTime: parsed.time });
      setSummaryTimeInput(parsed.time);
      setSummarySavedMsg(`Daily summary time saved (${parsed.time}).`);
    } catch (err) {
      setSummaryError(extractApiError(err, 'Failed to save daily summary time.'));
    }
  }

  async function handleRequestPermission() {
    const status = await requestRevisionNotificationPermission();
    setPermissionState(status);
  }

  async function handleSaveIntervals() {
    setIntervalsError(null);
    setIntervalsSavedMsg(null);
    const parsed = parseRevisionIntervalsInput(intervalsText);
    if (!parsed.ok) {
      setIntervalsError(parsed.error);
      return;
    }
    try {
      await updatePreferences.mutateAsync({ revisionIntervals: parsed.intervals });
      setIntervalsText(parsed.intervals.join(', '));
      setIntervalsSavedMsg('Revision intervals saved.');
    } catch (err) {
      setIntervalsError(extractApiError(err, 'Failed to save revision intervals.'));
    }
  }

  async function handleResetDefaultIntervals() {
    setIntervalsError(null);
    setIntervalsSavedMsg(null);
    const defaults = [...DEFAULT_REVISION_SCHEDULE_INTERVALS];
    try {
      await updatePreferences.mutateAsync({ revisionIntervals: defaults });
      setIntervalsText(defaults.join(', '));
      setIntervalsSavedMsg('Reset to default intervals (1, 3, 7, 28, 90).');
    } catch (err) {
      setIntervalsError(extractApiError(err, 'Failed to reset revision intervals.'));
    }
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

  const currentTheme = user?.preferences.theme ?? 'system';
  const currentTimeZone =
    user?.preferences.timezone && isValidIanaTimeZone(user.preferences.timezone)
      ? user.preferences.timezone
      : 'UTC';

  return (
    <ScreenContainer scrollable keyboardAware contentStyle={styles.container}>
      {/* 1. Profile */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Profile</Text>
        <TextInputField
          label="Full Name"
          value={nameInput}
          onChangeText={(val) => {
            setNameInput(val);
            setProfileError(null);
            setProfileSavedMsg(null);
          }}
          placeholder="Your full name"
        />
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>Email</Text>
          <Text style={[styles.value, { color: palette.text }]}>{user?.email ?? '—'}</Text>
        </View>
        {profileError ? <ErrorMessage message={profileError} /> : null}
        {profileSavedMsg ? (
          <Text style={[styles.successText, { color: '#10b981' }]}>{profileSavedMsg}</Text>
        ) : null}
        <PrimaryButton
          label="Save Profile"
          loading={updateProfile.isPending}
          disabled={updateProfile.isPending}
          onPress={() => void handleSaveProfile()}
        />
      </Card>

      {/* 2. Appearance */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Appearance</Text>
        <View
          style={[
            styles.segmented,
            { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
          ]}
        >
          {THEME_OPTIONS.map((opt) => {
            const active = currentTheme === opt.value;
            return (
              <Pressable
                key={opt.value}
                disabled={updatePreferences.isPending}
                onPress={() => void handleSelectTheme(opt.value)}
                style={[styles.segmentBtn, active && { backgroundColor: palette.primary }]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? palette.primaryText : palette.text },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {appearanceError ? <ErrorMessage message={appearanceError} /> : null}
      </Card>

      {/* 3. Timezone */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Timezone</Text>
        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>Current Timezone</Text>
          <Text style={[styles.value, { color: palette.text }]}>{currentTimeZone}</Text>
        </View>
        <Text style={[styles.helper, { color: palette.textMuted }]}>
          Used for Today task boundaries, Calendar dates, and Revision schedules.
        </Text>
        {timezoneError ? <ErrorMessage message={timezoneError} /> : null}
        {timezoneSavedMsg ? (
          <Text style={[styles.successText, { color: '#10b981' }]}>{timezoneSavedMsg}</Text>
        ) : null}
        <SecondaryButton
          label="Change Timezone"
          disabled={updatePreferences.isPending}
          onPress={() => setTimezoneModalOpen(true)}
        />
      </Card>

      {/* 4. Notifications and Daily Summary */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Notifications and Daily Summary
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

        <View style={[styles.divider, { backgroundColor: palette.border }]} />

        <View style={styles.row}>
          <Text style={[styles.label, { color: palette.textMuted }]}>
            Enable daily summary
          </Text>
          <Switch
            value={user?.preferences.dailySummaryEnabled ?? false}
            onValueChange={(val) => void handleToggleDailySummary(val)}
            disabled={updatePreferences.isPending}
          />
        </View>
        <TextInputField
          label="Daily Summary Time (HH:mm)"
          value={summaryTimeInput}
          onChangeText={(val) => {
            setSummaryTimeInput(val);
            setSummaryError(null);
            setSummarySavedMsg(null);
          }}
          placeholder="09:00"
        />
        {summaryError ? <ErrorMessage message={summaryError} /> : null}
        {summarySavedMsg ? (
          <Text style={[styles.successText, { color: '#10b981' }]}>{summarySavedMsg}</Text>
        ) : null}
        <SecondaryButton
          label="Save Summary Time"
          loading={updatePreferences.isPending}
          disabled={updatePreferences.isPending}
          onPress={() => void handleSaveDailySummaryTime()}
        />
      </Card>

      {/* 5. Revision Preferences */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Revision Preferences
        </Text>
        <Text style={[styles.helper, { color: palette.textMuted }]}>
          Comma-separated positive integers (1–365). Default: 1, 3, 7, 28, 90.
        </Text>
        <TextInputField
          label="Intervals (Days)"
          value={intervalsText}
          onChangeText={setIntervalsText}
          placeholder="1, 3, 7, 28, 90"
        />
        {intervalsError ? <ErrorMessage message={intervalsError} /> : null}
        {intervalsSavedMsg ? (
          <Text style={[styles.successText, { color: '#10b981' }]}>
            {intervalsSavedMsg}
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

      {/* 6. Offline Sync */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Offline Sync</Text>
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

      {/* 7. Data Import & Export */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Data Import & Export</Text>
        <Text style={{ color: palette.textMuted, fontSize: 13 }}>
          Import learning plans from CSV/Excel or export your Tasks, Roadmaps, Notes, and Revisions.
        </Text>
        <SecondaryButton
          label="Open Import & Export"
          onPress={() => router.push('/import-export' as Href)}
        />
      </Card>

      {/* 8. Account */}
      <Card>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Account</Text>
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
        <PrimaryButton
          label="Sign Out"
          danger
          loading={loggingOut}
          disabled={loggingOut}
          onPress={handleLogoutPress}
        />
      </Card>

      <TimezonePickerModal
        visible={timezoneModalOpen}
        selectedTimeZone={currentTimeZone}
        saving={updatePreferences.isPending}
        onSelect={(tz) => void handleSelectTimeZone(tz)}
        onClose={() => setTimezoneModalOpen(false)}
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
    paddingBottom: 32,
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
  segmented: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 7,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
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
