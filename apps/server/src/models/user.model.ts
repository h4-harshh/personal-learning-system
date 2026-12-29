import { APP_CONFIG } from '@pls/config';
import type { User, UserPreferences } from '@pls/shared-types';
import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';

export interface UserRecord {
  name: string;
  email: string;
  passwordHash: string;
  preferences: UserPreferences;
  revisionIntervalsCustomized?: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<UserRecord>;

const userPreferencesSchema = new Schema<UserPreferences>(
  {
    timezone: {
      type: String,
      required: true,
      trim: true,
      default: APP_CONFIG.defaults.timezone,
    },
    theme: {
      type: String,
      enum: ['light', 'dark', 'system'],
      required: true,
      default: APP_CONFIG.defaults.theme,
    },
    revisionIntervals: {
      type: [Number],
      required: true,
      default: () => [...APP_CONFIG.defaults.revisionIntervals],
    },
    dailySummaryEnabled: {
      type: Boolean,
      required: true,
      default: APP_CONFIG.defaults.dailySummaryEnabled,
    },
    dailySummaryTime: {
      type: String,
      required: true,
      default: APP_CONFIG.defaults.dailySummaryTime,
    },
    notificationsEnabled: {
      type: Boolean,
      required: true,
      default: APP_CONFIG.defaults.notificationsEnabled,
    },
  },
  { _id: false },
);

const userSchema = new Schema<UserRecord>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    preferences: {
      type: userPreferencesSchema,
      required: true,
      default: () => ({
        timezone: APP_CONFIG.defaults.timezone,
        theme: APP_CONFIG.defaults.theme,
        revisionIntervals: [...APP_CONFIG.defaults.revisionIntervals],
        dailySummaryEnabled: APP_CONFIG.defaults.dailySummaryEnabled,
        dailySummaryTime: APP_CONFIG.defaults.dailySummaryTime,
        notificationsEnabled: APP_CONFIG.defaults.notificationsEnabled,
      }),
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
    revisionIntervalsCustomized: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret['passwordHash'];
        delete ret['__v'];
        return ret;
      },
    },
  },
);

userSchema.index({ isActive: 1, createdAt: -1 });

export function toUserDto(doc: UserDocument): User {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    preferences: {
      timezone: doc.preferences.timezone,
      theme: doc.preferences.theme,
      revisionIntervals: [...doc.preferences.revisionIntervals],
      dailySummaryEnabled: doc.preferences.dailySummaryEnabled,
      dailySummaryTime: doc.preferences.dailySummaryTime,
      notificationsEnabled: doc.preferences.notificationsEnabled,
    },
    isActive: doc.isActive,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const UserModel: Model<UserRecord> =
  (mongoose.models['User'] as Model<UserRecord> | undefined) ??
  mongoose.model<UserRecord>('User', userSchema);
