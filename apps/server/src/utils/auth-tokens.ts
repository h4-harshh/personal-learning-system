import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './app-error.js';

export interface AccessTokenClaims {
  sub: string;
  email: string;
}

const DURATION_UNITS_MS: Record<string, number> = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

export function parseDurationToMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) {
    throw new Error(`Invalid duration format: ${duration}`);
  }
  const amount = Number(match[1]);
  const unit = match[2] ?? 'm';
  const multiplier = DURATION_UNITS_MS[unit];
  if (!multiplier) {
    throw new Error(`Unsupported duration unit: ${unit}`);
  }
  return amount * multiplier;
}

export function signAccessToken(userId: string, email: string): string {
  const payload: AccessTokenClaims = {
    sub: userId,
    email,
  };
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.sub !== 'string' ||
      typeof (decoded as Record<string, unknown>)['email'] !== 'string'
    ) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid access token');
    }
    return {
      sub: decoded.sub,
      email: (decoded as Record<string, unknown>)['email'] as string,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof jwt.TokenExpiredError) {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Access token has expired');
    }
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid access token');
  }
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return crypto.createHmac('sha256', env.REFRESH_TOKEN_SECRET).update(token).digest('hex');
}
