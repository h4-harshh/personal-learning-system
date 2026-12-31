import type { User } from '@pls/shared-types';
import { create } from 'zustand';

export type MobileAuthStatus =
  | 'idle'
  | 'checking'
  | 'authenticated'
  | 'unauthenticated'
  | 'network_error';

interface MobileAuthState {
  user: User | null;
  accessToken: string | null;
  status: MobileAuthStatus;
  bootstrapError: string | null;
  setSession: (user: User, accessToken: string) => void;
  setAccessToken: (accessToken: string | null) => void;
  setStatus: (status: MobileAuthStatus) => void;
  setNetworkError: (message: string) => void;
  clearSession: () => void;
}

/**
 * Keeps user profile and short-lived access tokens strictly in memory.
 * Refresh tokens are stored in Expo SecureStore.
 */
export const useAuthStore = create<MobileAuthState>((set) => ({
  user: null,
  accessToken: null,
  status: 'idle',
  bootstrapError: null,
  setSession: (user, accessToken) =>
    set({
      user,
      accessToken,
      status: 'authenticated',
      bootstrapError: null,
    }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setStatus: (status) => set({ status }),
  setNetworkError: (message) =>
    set({
      status: 'network_error',
      bootstrapError: message,
    }),
  clearSession: () =>
    set({
      user: null,
      accessToken: null,
      status: 'unauthenticated',
      bootstrapError: null,
    }),
}));
