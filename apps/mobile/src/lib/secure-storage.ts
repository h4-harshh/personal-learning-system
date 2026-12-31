import * as SecureStore from 'expo-secure-store';

const REFRESH_TOKEN_KEY = 'pls_mobile_refresh_token';

export interface SecureTokenStorage {
  getRefreshToken: () => Promise<string | null>;
  setRefreshToken: (token: string) => Promise<boolean>;
  deleteRefreshToken: () => Promise<void>;
}

export const secureTokenStorage: SecureTokenStorage = {
  async getRefreshToken(): Promise<string | null> {
    try {
      const value = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
      return typeof value === 'string' && value.length > 0 ? value : null;
    } catch {
      return null;
    }
  },

  async setRefreshToken(token: string): Promise<boolean> {
    try {
      await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
      return true;
    } catch {
      return false;
    }
  },

  async deleteRefreshToken(): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
    } catch {
      // Ignore storage deletion failures during cleanup
    }
  },
};
