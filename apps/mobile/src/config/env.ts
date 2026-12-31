const PRODUCTION_API_BASE_URL = 'https://pls-server-ffmx.onrender.com';
const ANDROID_EMULATOR_API_BASE_URL = 'http://10.0.2.2:4000';
const ENV_PUBLIC_API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;

export function resolveMobileApiBaseUrl(
  rawUrl = ENV_PUBLIC_API_BASE_URL,
  isDev = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production',
): string {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  const candidate = trimmed.length > 0
    ? trimmed
    : isDev
      ? ANDROID_EMULATOR_API_BASE_URL
      : PRODUCTION_API_BASE_URL;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error(`Invalid EXPO_PUBLIC_API_BASE_URL: "${candidate}"`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`EXPO_PUBLIC_API_BASE_URL must use http or https protocol: "${candidate}"`);
  }

  return candidate.replace(/\/+$/, '');
}

export const mobileEnv = {
  apiBaseUrl: resolveMobileApiBaseUrl(),
  isDev: typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production',
} as const;
