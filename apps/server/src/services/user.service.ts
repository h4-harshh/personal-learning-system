import type { User, UserPreferences } from '@pls/shared-types';
import type { UpdatePreferencesInput, UpdateProfileInput } from '@pls/shared-validation';
import { toUserDto } from '../models/user.model.js';
import { userRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/app-error.js';

export const userService = {
  async getProfile(userId: string): Promise<User> {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return toUserDto(user);
  },

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<User> {
    const updated = await userRepository.updateProfile(userId, input);
    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return toUserDto(updated);
  },

  async getPreferences(userId: string): Promise<UserPreferences> {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return toUserDto(user).preferences;
  },

  async updatePreferences(
    userId: string,
    input: UpdatePreferencesInput,
  ): Promise<UserPreferences> {
    const normalizedInput: UpdatePreferencesInput = {
      ...input,
      ...(input.revisionIntervals !== undefined
        ? { revisionIntervals: [...input.revisionIntervals].sort((a, b) => a - b) }
        : {}),
    };
    const updated = await userRepository.updatePreferences(userId, normalizedInput, {
      markRevisionIntervalsCustomized: input.revisionIntervals !== undefined,
    });
    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return toUserDto(updated).preferences;
  },
};
