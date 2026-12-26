import type { User } from '@pls/shared-types';
import { create } from 'zustand';

export type AuthStatus = 'idle' | 'checking' | 'authenticated' | 'unauthenticated';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  status: AuthStatus;
  setSession: (user: User, accessToken: string) => void;
  setAccessToken: (accessToken: string | null) => void;
  setStatus: (status: AuthStatus) => void;
  clearSession: () => void;
}

/**
 * Keeps authentication state and short-lived access tokens strictly in memory.
 * Refresh tokens are managed via HttpOnly cookies by the backend.
 */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  status: 'idle',
  setSession: (user, accessToken) =>
    set({
      user,
      accessToken,
      status: 'authenticated',
    }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setStatus: (status) => set({ status }),
  clearSession: () =>
    set({
      user: null,
      accessToken: null,
      status: 'unauthenticated',
    }),
}));
