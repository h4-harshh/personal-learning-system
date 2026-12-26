import type { ThemePreference } from '@pls/shared-types';
import { PageContainer } from '../components/layout/PageContainer';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Select,
  Tabs,
} from '../components/ui';
import { useAuthStore } from '../store/auth';
import { useThemeStore } from '../store/theme';

export function SettingsPage() {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const user = useAuthStore((s) => s.user);

  return (
    <PageContainer
      title="Settings"
      description="Manage appearance, theme preferences, and account details."
    >
      <Tabs
        items={[
          {
            id: 'appearance',
            label: 'Appearance',
            content: (
              <Card>
                <CardHeader>
                  <CardTitle>Theme</CardTitle>
                  <CardDescription>
                    Choose light, dark, or follow your system preference.
                  </CardDescription>
                </CardHeader>
                <CardContent className="max-w-xs">
                  <Select
                    label="Color theme"
                    value={theme}
                    onChange={(e) => setTheme(e.target.value as ThemePreference)}
                    options={[
                      { label: 'System', value: 'system' },
                      { label: 'Light', value: 'light' },
                      { label: 'Dark', value: 'dark' },
                    ]}
                  />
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
                  <CardDescription>Authenticated user session details.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p>
                    <span className="text-zinc-500 dark:text-zinc-400">Name: </span>
                    <span className="font-medium">{user?.name ?? '—'}</span>
                  </p>
                  <p>
                    <span className="text-zinc-500 dark:text-zinc-400">Email: </span>
                    <span className="font-medium">{user?.email ?? '—'}</span>
                  </p>
                </CardContent>
              </Card>
            ),
          },
        ]}
      />
    </PageContainer>
  );
}
