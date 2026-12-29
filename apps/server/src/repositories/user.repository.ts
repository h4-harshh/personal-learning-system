import type { UpdatePreferencesInput, UpdateProfileInput } from '@pls/shared-validation';
import { UserModel, type UserDocument } from '../models/user.model.js';

export interface CreateUserParams {
  name: string;
  email: string;
  passwordHash: string;
  timezone?: string;
}

export const userRepository = {
  findByEmail(email: string): Promise<UserDocument | null> {
    return UserModel.findOne({ email: email.trim().toLowerCase() }).exec();
  },

  findByEmailWithPassword(email: string): Promise<UserDocument | null> {
    return UserModel.findOne({ email: email.trim().toLowerCase() })
      .select('+passwordHash')
      .exec();
  },

  findById(id: string): Promise<UserDocument | null> {
    return UserModel.findById(id).exec();
  },

  create(params: CreateUserParams): Promise<UserDocument> {
    return UserModel.create({
      name: params.name.trim(),
      email: params.email.trim().toLowerCase(),
      passwordHash: params.passwordHash,
      ...(params.timezone ? { preferences: { timezone: params.timezone } } : {}),
    });
  },

  updateProfile(id: string, input: UpdateProfileInput): Promise<UserDocument | null> {
    const update: Record<string, unknown> = {};
    if (input.name !== undefined) {
      update['name'] = input.name;
    }

    return UserModel.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).exec();
  },

  updatePreferences(
    id: string,
    input: UpdatePreferencesInput,
    options?: { markRevisionIntervalsCustomized?: boolean },
  ): Promise<UserDocument | null> {
    const update: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined) {
        update[`preferences.${key}`] = value;
      }
    }
    if (options?.markRevisionIntervalsCustomized) {
      update['revisionIntervalsCustomized'] = true;
    }

    return UserModel.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true }).exec();
  },

  async migrateLegacyRevisionIntervals(id: string, nextIntervals: number[]): Promise<void> {
    await UserModel.updateOne(
      { _id: id, revisionIntervalsCustomized: { $ne: true } },
      {
        $set: {
          'preferences.revisionIntervals': nextIntervals,
          revisionIntervalsCustomized: false,
        },
      },
    ).exec();
  },
};
