import type { MobileAuthStatus } from '../store/auth';

export function resolveAuthRedirect(
  status: MobileAuthStatus,
  segments: string[],
): '/(auth)/login' | '/(tabs)' | null {
  if (status === 'idle' || status === 'checking' || status === 'network_error') {
    return null;
  }

  const inAuthGroup = segments[0] === '(auth)';

  if (status === 'unauthenticated' && !inAuthGroup) {
    return '/(auth)/login';
  }

  if (status === 'authenticated' && (inAuthGroup || segments.length === 0)) {
    return '/(tabs)';
  }

  return null;
}
