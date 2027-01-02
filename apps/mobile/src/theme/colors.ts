import type { ThemePreference } from '@pls/shared-types';
import { useColorScheme } from 'react-native';
import { useAuthStore } from '../store/auth';

export interface MobilePalette {
  background: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  danger: string;
  dangerBg: string;
  dangerBorder: string;
  inputBg: string;
}

export const LIGHT_PALETTE: MobilePalette = {
  background: '#f8fafc',
  surface: '#ffffff',
  surfaceMuted: '#f1f5f9',
  border: '#e2e8f0',
  text: '#0f172a',
  textMuted: '#64748b',
  primary: '#4f46e5',
  primaryText: '#ffffff',
  danger: '#dc2626',
  dangerBg: '#fef2f2',
  dangerBorder: '#fecaca',
  inputBg: '#ffffff',
};

export const DARK_PALETTE: MobilePalette = {
  background: '#020617',
  surface: '#0f172a',
  surfaceMuted: '#1e293b',
  border: '#1e293b',
  text: '#f8fafc',
  textMuted: '#94a3b8',
  primary: '#6366f1',
  primaryText: '#ffffff',
  danger: '#f87171',
  dangerBg: '#450a0a',
  dangerBorder: '#7f1d1d',
  inputBg: '#0f172a',
};

export function resolveThemeMode(
  themePreference?: ThemePreference | null,
  systemScheme?: 'light' | 'dark' | null,
): { palette: MobilePalette; isDark: boolean } {
  const isDark =
    themePreference === 'dark'
      ? true
      : themePreference === 'light'
        ? false
        : systemScheme === 'dark';

  return {
    palette: isDark ? DARK_PALETTE : LIGHT_PALETTE,
    isDark,
  };
}

export function useMobileTheme(): { palette: MobilePalette; isDark: boolean } {
  const scheme = useColorScheme();
  const themePreference = useAuthStore((s) => s.user?.preferences.theme);
  return resolveThemeMode(themePreference, scheme);
}
