import type { UpdatePreferencesRequest, UpdateProfileRequest } from '@pls/shared-types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../lib/api';
import { useAuthStore } from '../../../store/auth';

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateProfileRequest) =>
      (await apiClient.updateProfile(input)).data,
    onSuccess: (updatedUser) => {
      const state = useAuthStore.getState();
      if (state.accessToken) {
        state.setSession(updatedUser, state.accessToken);
      }
      void queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
    },
  });
}

export function useUpdateUserPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdatePreferencesRequest) =>
      (await apiClient.updatePreferences(input)).data,
    onSuccess: (preferences) => {
      const state = useAuthStore.getState();
      if (state.user && state.accessToken) {
        state.setSession({ ...state.user, preferences }, state.accessToken);
      }
      void queryClient.invalidateQueries({ queryKey: ['users', 'preferences'] });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['revisions'] });
    },
  });
}
