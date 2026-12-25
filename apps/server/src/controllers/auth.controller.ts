import { APP_CONFIG } from '@pls/config';
import type {
  AuthResponse,
  LogoutResponse,
  RefreshResponse,
  UserProfileResponse,
} from '@pls/shared-types';
import type { LoginInput, RefreshTokenInput, RegisterInput } from '@pls/shared-validation';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { authService } from '../services/auth.service.js';
import { AppError } from '../utils/app-error.js';
import { parseDurationToMs } from '../utils/auth-tokens.js';

function getRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: `${APP_CONFIG.apiPrefix}/auth`,
    maxAge: parseDurationToMs(env.REFRESH_TOKEN_EXPIRES_IN),
  };
}

function isTokenClient(req: Request): boolean {
  return (
    req.headers['x-client-platform'] === 'mobile' || req.headers['x-auth-mode'] === 'token'
  );
}

function extractRefreshToken(req: Request): string | undefined {
  if (isTokenClient(req)) {
    const bodyToken = (req.body as RefreshTokenInput | undefined)?.refreshToken;
    return typeof bodyToken === 'string' && bodyToken.length > 0 ? bodyToken : undefined;
  }

  const cookies = req.cookies as Record<string, unknown> | undefined;
  const cookieToken = cookies?.[APP_CONFIG.auth.refreshCookieName];
  return typeof cookieToken === 'string' && cookieToken.length > 0 ? cookieToken : undefined;
}

export const authController = {
  async register(req: Request, res: Response<AuthResponse>, next: NextFunction): Promise<void> {
    try {
      const input = req.body as RegisterInput;
      const result = await authService.register(input, req.headers['user-agent']);

      const tokenClient = isTokenClient(req);
      if (!tokenClient) {
        res.cookie(
          APP_CONFIG.auth.refreshCookieName,
          result.rawRefreshToken,
          getRefreshCookieOptions(),
        );
      }

      res.status(201).json({
        success: true,
        data: {
          ...result.session,
          ...(tokenClient ? { refreshToken: result.rawRefreshToken } : {}),
        },
        message: 'Registration successful',
      });
    } catch (error) {
      next(error);
    }
  },

  async login(req: Request, res: Response<AuthResponse>, next: NextFunction): Promise<void> {
    try {
      const input = req.body as LoginInput;
      const result = await authService.login(input, req.headers['user-agent']);

      const tokenClient = isTokenClient(req);
      if (!tokenClient) {
        res.cookie(
          APP_CONFIG.auth.refreshCookieName,
          result.rawRefreshToken,
          getRefreshCookieOptions(),
        );
      }

      res.status(200).json({
        success: true,
        data: {
          ...result.session,
          ...(tokenClient ? { refreshToken: result.rawRefreshToken } : {}),
        },
        message: 'Login successful',
      });
    } catch (error) {
      next(error);
    }
  },

  async refresh(req: Request, res: Response<RefreshResponse>, next: NextFunction): Promise<void> {
    try {
      const rawRefreshToken = extractRefreshToken(req);
      if (!rawRefreshToken) {
        throw new AppError(401, 'REFRESH_TOKEN_MISSING', 'Refresh token is required');
      }

      const result = await authService.refresh(rawRefreshToken, req.headers['user-agent']);

      const tokenClient = isTokenClient(req);
      if (!tokenClient) {
        res.cookie(
          APP_CONFIG.auth.refreshCookieName,
          result.rawRefreshToken,
          getRefreshCookieOptions(),
        );
      }

      res.status(200).json({
        success: true,
        data: {
          ...result.session,
          ...(tokenClient ? { refreshToken: result.rawRefreshToken } : {}),
        },
        message: 'Session refreshed',
      });
    } catch (error) {
      next(error);
    }
  },

  async logout(req: Request, res: Response<LogoutResponse>, next: NextFunction): Promise<void> {
    try {
      const rawRefreshToken = extractRefreshToken(req);
      const data = await authService.logout(rawRefreshToken);

      if (!isTokenClient(req)) {
        res.clearCookie(APP_CONFIG.auth.refreshCookieName, {
          httpOnly: true,
          secure: env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: `${APP_CONFIG.apiPrefix}/auth`,
        });
      }

      res.status(200).json({
        success: true,
        data,
        message: 'Logged out successfully',
      });
    } catch (error) {
      next(error);
    }
  },

  async me(req: Request, res: Response<UserProfileResponse>, next: NextFunction): Promise<void> {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const user = await authService.getCurrentUser(req.auth.userId);
      res.status(200).json({
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  },
};
