import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface RefreshSessionRecord {
  userId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date;
  userAgent?: string;
  createdAt: Date;
}

export type RefreshSessionDocument = HydratedDocument<RefreshSessionRecord>;

const refreshSessionSchema = new Schema<RefreshSessionRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    lastUsedAt: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

refreshSessionSchema.index({ userId: 1, revokedAt: 1 });
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshSessionModel: Model<RefreshSessionRecord> =
  (mongoose.models['RefreshSession'] as Model<RefreshSessionRecord> | undefined) ??
  mongoose.model<RefreshSessionRecord>('RefreshSession', refreshSessionSchema);
