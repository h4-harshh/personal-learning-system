import { APP_CONFIG, DEFAULT_REVISION_SCHEDULE_INTERVALS } from '@pls/config';
import type { ThemePreference } from '@pls/shared-types';
import { updatePreferencesSchema, updateProfileSchema } from '@pls/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { PageContainer } from '../components/layout/PageContainer';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  LoadingState,
  Select,
  Tabs,
} from '../components/ui';
import { apiClient } from '../lib/api';
import { getErrorMessage } from '../lib/error';
import { useAuthStore } from '../store/auth';
import { useThemeStore } from '../store/theme';

export function SettingsPage() {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const setSession = useAuthStore((s) => s.setSession);
  const setTheme = useThemeStore((s) => s.setTheme);

  const profileQuery = useQuery({
    queryKey: ['users', 'me'],
    queryFn: () => apiClient.getProfile().then((res) => res.data),
  });

  const preferencesQuery = useQuery({
    queryKey: ['users', 'preferences'],
    queryFn: () => apiClient.getPreferences().then((res) => res.data),
  });

  const [name, setName] = useState('');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  const [themePref, setThemePref] = useState<ThemePreference>('system');
  const [timezone, setTimezone] = useState('UTC');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [dailySummaryEnabled, setDailySummaryEnabled] = useState(false);
  const [dailySummaryTime, setDailySummaryTime] = useState('09:00');
  const [revisionIntervalsText, setRevisionIntervalsText] = useState(
    DEFAULT_REVISION_SCHEDULE_INTERVALS.join(', '),
  );
  const [prefError, setPrefError] = useState<string | null>(null);
  const [prefSaved, setPrefSaved] = useState(false);

  useEffect(() => {
    if (profileQuery.data) {
      setName(profileQuery.data.name);
    }
  }, [profileQuery.data]);

  useEffect(() => {
    if (preferencesQuery.data) {
      setThemePref(preferencesQuery.data.theme);
      setTimezone(preferencesQuery.data.timezone);
      setNotificationsEnabled(preferencesQuery.data.notificationsEnabled);
      setDailySummaryEnabled(preferencesQuery.data.dailySummaryEnabled);
      setDailySummaryTime(preferencesQuery.data.dailySummaryTime);
      const intervals = preferencesQuery.data.revisionIntervals;
      const legacy = APP_CONFIG.defaults.revisionIntervals;
      const isLegacy =
        intervals.length === legacy.length && intervals.every((v, idx) => v === legacy[idx]);
      setRevisionIntervalsText(
        (isLegacy ? DEFAULT_REVISION_SCHEDULE_INTERVALS : intervals).join(', '),
      );
    }
  }, [preferencesQuery.data]);

  const updateProfileMutation = useMutation({
    mutationFn: (nextName: string) => apiClient.updateProfile({ name: nextName }),
    onSuccess: (res) => {
      queryClient.setQueryData(['users', 'me'], res.data);
      if (accessToken) {
        setSession(res.data, accessToken);
      }
      setProfileSaved(true);
    },
    onError: (err) => {
      setProfileError(getErrorMessage(err, 'Failed to update profile'));
    },
  });

  const updatePreferencesMutation = useMutation({
    mutationFn: (payload: {
      theme: ThemePreference;
      timezone: string;
      notificationsEnabled: boolean;
      dailySummaryEnabled: boolean;
      dailySummaryTime: string;
      revisionIntervals: number[];
    }) => apiClient.updatePreferences(payload),
    onSuccess: (res) => {
      queryClient.setQueryData(['users', 'preferences'], res.data);
      const currentUser = useAuthStore.getState().user;
      if (currentUser && accessToken) {
        setSession({ ...currentUser, preferences: res.data }, accessToken);
      }
      setTheme(res.data.theme);
      setPrefSaved(true);
    },
    onError: (err) => {
      setPrefError(getErrorMessage(err, 'Failed to update preferences'));
    },
  });

  function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError(null);
    setProfileSaved(false);

    const parsed = updateProfileSchema.safeParse({ name });
    if (!parsed.success) {
      setProfileError(parsed.error.flatten().fieldErrors.name?.[0] ?? 'Invalid profile input');
      return;
    }

    if (parsed.data.name !== undefined) {
      updateProfileMutation.mutate(parsed.data.name);
    }
  }

  function handlePreferencesSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPrefError(null);
    setPrefSaved(false);

    const rawTokens = revisionIntervalsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedIntervals = rawTokens.map((s) => Number(s));
    if (
      rawTokens.length === 0 ||
      parsedIntervals.some((n) => !Number.isInteger(n) || n < 1 || n > 365)
    ) {
      setPrefError('Revision intervals must be comma-separated positive integers (1–365)');
      return;
    }

    const payload = {
      theme: themePref,
      timezone,
      notificationsEnabled,
      dailySummaryEnabled,
      dailySummaryTime,
      revisionIntervals: [...parsedIntervals].sort((a, b) => a - b),
    };

    const parsed = updatePreferencesSchema.safeParse(payload);
    if (!parsed.success) {
      const formErr = parsed.error.flatten().formErrors[0];
      const firstError = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      setPrefError(firstError ?? formErr ?? 'Invalid preferences input');
      return;
    }

    updatePreferencesMutation.mutate(payload);
  }

  if (profileQuery.isLoading || preferencesQuery.isLoading) {
    return (
      <PageContainer title="Settings" description="Manage your profile and preferences.">
        <LoadingState label="Loading settings..." />
      </PageContainer>
    );
  }

  if (profileQuery.isError || preferencesQuery.isError) {
    return (
      <PageContainer title="Settings" description="Manage your profile and preferences.">
        <ErrorState
          message={getErrorMessage(profileQuery.error ?? preferencesQuery.error)}
          onRetry={() => {
            void profileQuery.refetch();
            void preferencesQuery.refetch();
          }}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer
      title="Settings"
      description="Manage appearance, preferences, and account details."
    >
      <Tabs
        items={[
          {
            id: 'preferences',
            label: 'Preferences',
            content: (
              <Card>
                <CardHeader>
                  <CardTitle>Workspace Preferences</CardTitle>
                  <CardDescription>
                    Synced with your account via /api/v1/users/preferences.
                  </CardDescription>
                </CardHeader>
                <CardContent className="max-w-md">
                  <form onSubmit={handlePreferencesSubmit} className="space-y-4">
                    {prefError ? (
                      <div
                        role="alert"
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
                      >
                        {prefError}
                      </div>
                    ) : null}

                    {prefSaved ? (
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        Preferences saved.
                      </p>
                    ) : null}

                    <Select
                      label="Color theme"
                      value={themePref}
                      onChange={(e) => setThemePref(e.target.value as ThemePreference)}
                      options={[
                        { label: 'System', value: 'system' },
                        { label: 'Light', value: 'light' },
                        { label: 'Dark', value: 'dark' },
                      ]}
                    />

                    <Input
                      label="Timezone"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      placeholder="UTC"
                    />

                    <Input
                      label="Daily summary time (HH:mm)"
                      value={dailySummaryTime}
                      onChange={(e) => setDailySummaryTime(e.target.value)}
                      placeholder="09:00"
                    />

                    <Input
                      label="Revision intervals (days, comma-separated)"
                      value={revisionIntervalsText}
                      onChange={(e) => setRevisionIntervalsText(e.target.value)}
                      placeholder="1, 3, 7, 28, 90"
                    />

                    <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={notificationsEnabled}
                        onChange={(e) => setNotificationsEnabled(e.target.checked)}
                        className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      Enable notifications
                    </label>

                    <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={dailySummaryEnabled}
                        onChange={(e) => setDailySummaryEnabled(e.target.checked)}
                        className="rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      Enable daily summary
                    </label>

                    <Button type="submit" loading={updatePreferencesMutation.isPending}>
                      Save preferences
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ),
          },
          {
            id: 'account',
            label: 'Account',
            content: (
              <Card>
                <CardHeader>
                  <CardTitle>Profile</CardTitle>
                  <CardDescription>
                    Synced with your account via /api/v1/users/me.
                  </CardDescription>
                </CardHeader>
                <CardContent className="max-w-md">
                  <form onSubmit={handleProfileSubmit} className="space-y-4">
                    {profileError ? (
                      <div
                        role="alert"
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
                      >
                        {profileError}
                      </div>
                    ) : null}

                    {profileSaved ? (
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        Profile updated.
                      </p>
                    ) : null}

                    <Input
                      label="Full name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />

                    <Input
                      label="Email"
                      value={profileQuery.data?.email ?? ''}
                      disabled
                      hint="Email cannot be changed"
                    />

                    <Button type="submit" loading={updateProfileMutation.isPending}>
                      Save profile
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ),
          },
        ]}
      />
    </PageContainer>
  );
}
