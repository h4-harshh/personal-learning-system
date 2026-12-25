import type { Types } from 'mongoose';
import {
  RefreshSessionModel,
  type RefreshSessionDocument,
} from '../models/refresh-session.model.js';

export interface CreateRefreshSessionParams {
  userId: Types.ObjectId | string;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
}

export const refreshSessionRepository = {
  create(params: CreateRefreshSessionParams): Promise<RefreshSessionDocument> {
    return RefreshSessionModel.create({
      userId: params.userId,
      tokenHash: params.tokenHash,
      expiresAt: params.expiresAt,
      lastUsedAt: new Date(),
      ...(params.userAgent ? { userAgent: params.userAgent } : {}),
    });
  },

  findByTokenHash(tokenHash: string): Promise<RefreshSessionDocument | null> {
    return RefreshSessionModel.findOne({ tokenHash }).exec();
  },

  revokeById(id: Types.ObjectId | string): Promise<RefreshSessionDocument | null> {
    return RefreshSessionModel.findByIdAndUpdate(
      id,
      { $set: { revokedAt: new Date(), lastUsedAt: new Date() } },
      { new: true },
    ).exec();
  },

  async revokeAllForUser(userId: Types.ObjectId | string): Promise<void> {
    await RefreshSessionModel.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    ).exec();
  },
};
