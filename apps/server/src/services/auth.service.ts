import bcrypt from 'bcryptjs';
import type { AuthSessionData, RefreshSessionData, User } from '@pls/shared-types';
import type { LoginInput, RegisterInput } from '@pls/shared-validation';
import { env } from '../config/env.js';
import { toUserDto } from '../models/user.model.js';
import { refreshSessionRepository } from '../repositories/refresh-session.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/app-error.js';
import {
  generateRefreshToken,
  hashRefreshToken,
  parseDurationToMs,
  signAccessToken,
} from '../utils/auth-tokens.js';

const BCRYPT_ROUNDS = env.NODE_ENV === 'test' ? 6 : 12;

export interface AuthTokenBundle {
  session: AuthSessionData;
  rawRefreshToken: string;
}

export interface RefreshTokenBundle {
  session: RefreshSessionData;
  rawRefreshToken: string;
}

async function issueSessionTokens(
  userId: string,
  email: string,
  userAgent?: string,
): Promise<{ accessToken: string; rawRefreshToken: string }> {
  const accessToken = signAccessToken(userId, email);
  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + parseDurationToMs(env.REFRESH_TOKEN_EXPIRES_IN));

  await refreshSessionRepository.create({
    userId,
    tokenHash,
    expiresAt,
    userAgent,
  });

  return { accessToken, rawRefreshToken };
}

export const authService = {
  async register(input: RegisterInput, userAgent?: string): Promise<AuthTokenBundle> {
    const existing = await userRepository.findByEmail(input.email);
    if (existing) {
      throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const createdUser = await userRepository.create({
      name: input.name,
      email: input.email,
      passwordHash,
      timezone: input.timezone,
    });

    const userDto = toUserDto(createdUser);
    const { accessToken, rawRefreshToken } = await issueSessionTokens(
      userDto.id,
      userDto.email,
      userAgent,
    );

    return {
      session: {
        user: userDto,
        accessToken,
        expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      },
      rawRefreshToken,
    };
  },

  async login(input: LoginInput, userAgent?: string): Promise<AuthTokenBundle> {
    const user = await userRepository.findByEmailWithPassword(input.email);
    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'User account is inactive');
    }

    const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const userDto = toUserDto(user);
    const { accessToken, rawRefreshToken } = await issueSessionTokens(
      userDto.id,
      userDto.email,
      userAgent,
    );

    return {
      session: {
        user: userDto,
        accessToken,
        expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      },
      rawRefreshToken,
    };
  },

  async refresh(rawRefreshToken: string, userAgent?: string): Promise<RefreshTokenBundle> {
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const existingSession = await refreshSessionRepository.findByTokenHash(tokenHash);

    if (!existingSession) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
    }

    if (existingSession.revokedAt !== null) {
      await refreshSessionRepository.revokeAllForUser(existingSession.userId);
      throw new AppError(
        401,
        'REFRESH_TOKEN_REUSED',
        'Refresh token reuse detected. All active sessions have been revoked.',
      );
    }

    if (existingSession.expiresAt.getTime() <= Date.now()) {
      await refreshSessionRepository.revokeById(existingSession._id);
      throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token has expired');
    }

    const user = await userRepository.findById(existingSession.userId.toString());
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user no longer exists');
    }

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'User account is inactive');
    }

    await refreshSessionRepository.revokeById(existingSession._id);

    const { accessToken, rawRefreshToken: rotatedRefreshToken } = await issueSessionTokens(
      user._id.toString(),
      user.email,
      userAgent,
    );

    return {
      session: {
        accessToken,
        expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      },
      rawRefreshToken: rotatedRefreshToken,
    };
  },

  async logout(rawRefreshToken?: string): Promise<{ loggedOut: boolean }> {
    if (!rawRefreshToken) {
      return { loggedOut: true };
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const session = await refreshSessionRepository.findByTokenHash(tokenHash);
    if (session && session.revokedAt === null) {
      await refreshSessionRepository.revokeById(session._id);
    }

    return { loggedOut: true };
  },

  async getCurrentUser(userId: string): Promise<User> {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return toUserDto(user);
  },
};
