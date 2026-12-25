import type { ClientSession, Types } from 'mongoose';
import { TagModel, type TagDocument } from '../models/tag.model.js';

export const tagRepository = {
  findAllByUser(userId: Types.ObjectId): Promise<TagDocument[]> {
    return TagModel.find({ userId }).sort({ normalizedName: 1 }).exec();
  },

  findByIdAndUser(id: Types.ObjectId, userId: Types.ObjectId): Promise<TagDocument | null> {
    return TagModel.findOne({ _id: id, userId }).exec();
  },

  findByNormalizedName(
    userId: Types.ObjectId,
    normalizedName: string,
  ): Promise<TagDocument | null> {
    return TagModel.findOne({ userId, normalizedName }).exec();
  },

  countOwnedByIds(ids: Types.ObjectId[], userId: Types.ObjectId): Promise<number> {
    if (ids.length === 0) {
      return Promise.resolve(0);
    }
    return TagModel.countDocuments({ _id: { $in: ids }, userId }).exec();
  },

  create(data: {
    userId: Types.ObjectId;
    name: string;
    normalizedName: string;
    color?: string;
  }): Promise<TagDocument> {
    return TagModel.create(data);
  },

  updateByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    setFields: Record<string, unknown>,
    unsetFields: Record<string, 1>,
  ): Promise<TagDocument | null> {
    const update: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) {
      update['$set'] = setFields;
    }
    if (Object.keys(unsetFields).length > 0) {
      update['$unset'] = unsetFields;
    }
    return TagModel.findOneAndUpdate({ _id: id, userId }, update, {
      new: true,
      runValidators: true,
    }).exec();
  },

  deleteByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<TagDocument | null> {
    return TagModel.findOneAndDelete(
      { _id: id, userId },
      session ? { session } : undefined,
    ).exec();
  },
};
