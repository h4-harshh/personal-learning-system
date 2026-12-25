import { APP_CONFIG } from '@pls/config';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/app-error.js';

function getAllowedOrigins(): string[] {
  return env.WEB_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Protects cookie-authenticated endpoints (refresh/logout) against CSRF.
 * Mobile/native clients without a refresh cookie bypass cookie CSRF checks.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const hasRefreshCookie = typeof cookies?.[APP_CONFIG.auth.refreshCookieName] === 'string';

  if (!hasRefreshCookie) {
    next();
    return;
  }

  const origin = req.headers.origin;
  const allowedOrigins = getAllowedOrigins();

  if (origin) {
    if (!allowedOrigins.includes(origin)) {
      next(new AppError(403, 'CSRF_FORBIDDEN', 'Invalid request origin'));
      return;
    }
    next();
    return;
  }

  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'XMLHttpRequest') {
    next();
    return;
  }

  next(
    new AppError(
      403,
      'CSRF_FORBIDDEN',
      'Missing Origin or X-Requested-With header for cookie-based request',
    ),
  );
}
