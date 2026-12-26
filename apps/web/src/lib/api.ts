import { createApiClient } from '@pls/api-client';
import { useAuthStore } from '../store/auth';
import { webEnv } from './env';

export const apiClient = createApiClient({
  baseUrl: webEnv.apiBaseUrl,
  credentials: 'include',
  getHeaders: () => {
    const token = useAuthStore.getState().accessToken;
    const headers: Record<string, string> = {
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  },
});

export async function bootstrapAuthSession(): Promise<void> {
  const store = useAuthStore.getState();
  if (store.status === 'checking') {
    return;
  }

  store.setStatus('checking');
  try {
    const refreshRes = await apiClient.refresh();
    store.setAccessToken(refreshRes.data.accessToken);
    const meRes = await apiClient.getMe();
    store.setSession(meRes.data, refreshRes.data.accessToken);
  } catch {
    store.clearSession();
  }
}

export async function logoutAuthSession(): Promise<void> {
  try {
    await apiClient.logout();
  } finally {
    useAuthStore.getState().clearSession();
  }
}
