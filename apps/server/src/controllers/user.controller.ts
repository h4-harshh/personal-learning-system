import type { UserPreferencesResponse, UserProfileResponse } from '@pls/shared-types';
import type { UpdatePreferencesInput, UpdateProfileInput } from '@pls/shared-validation';
import type { NextFunction, Request, Response } from 'express';
import { userService } from '../services/user.service.js';
import { AppError } from '../utils/app-error.js';

export const userController = {
  async getProfile(
    req: Request,
    res: Response<UserProfileResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const user = await userService.getProfile(req.auth.userId);
      res.status(200).json({
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  },

  async updateProfile(
    req: Request,
    res: Response<UserProfileResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const input = req.body as UpdateProfileInput;
      const user = await userService.updateProfile(req.auth.userId, input);
      res.status(200).json({
        success: true,
        data: user,
        message: 'Profile updated successfully',
      });
    } catch (error) {
      next(error);
    }
  },

  async getPreferences(
    req: Request,
    res: Response<UserPreferencesResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const preferences = await userService.getPreferences(req.auth.userId);
      res.status(200).json({
        success: true,
        data: preferences,
      });
    } catch (error) {
      next(error);
    }
  },

  async updatePreferences(
    req: Request,
    res: Response<UserPreferencesResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const input = req.body as UpdatePreferencesInput;
      const preferences = await userService.updatePreferences(req.auth.userId, input);
      res.status(200).json({
        success: true,
        data: preferences,
        message: 'Preferences updated successfully',
      });
    } catch (error) {
      next(error);
    }
  },
};
