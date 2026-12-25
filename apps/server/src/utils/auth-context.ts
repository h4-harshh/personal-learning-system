import type { Request } from 'express';
import { AppError } from './app-error.js';

export function requireUserId(req: Request): string {
  if (!req.auth) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }
  return req.auth.userId;
}

export function requireParam(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string' || value.length === 0) {
    throw new AppError(400, 'INVALID_IDENTIFIER', `Missing route parameter: ${name}`);
  }
  return value;
}
