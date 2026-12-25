import type { NextFunction, Request, Response } from 'express';
import { toUserDto } from '../models/user.model.js';
import { userRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/app-error.js';
import { verifyAccessToken } from '../utils/auth-tokens.js';

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    const claims = verifyAccessToken(token);
    const user = await userRepository.findById(claims.sub);

    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user no longer exists');
    }

    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'User account is inactive');
    }

    req.auth = {
      userId: user._id.toString(),
      user: toUserDto(user),
    };

    next();
  } catch (error) {
    next(error);
  }
}
