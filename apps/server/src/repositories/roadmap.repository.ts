import type { RoadmapStatus } from '@pls/shared-types';
import type { ClientSession, Types } from 'mongoose';
import { RoadmapModel, type RoadmapDocument } from '../models/roadmap.model.js';

export const roadmapRepository = {
  findAllByUser(userId: Types.ObjectId): Promise<RoadmapDocument[]> {
    return RoadmapModel.find({ userId }).sort({ updatedAt: -1, createdAt: -1 }).exec();
  },

  findByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<RoadmapDocument | null> {
    return RoadmapModel.findOne(
      { _id: id, userId },
      null,
      session ? { session } : undefined,
    ).exec();
  },

  create(data: {
    userId: Types.ObjectId;
    title: string;
    description?: string;
    category?: string;
    color?: string;
    status: RoadmapStatus;
  }): Promise<RoadmapDocument> {
    return RoadmapModel.create(data);
  },

  updateByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    setFields: Record<string, unknown>,
    unsetFields: Record<string, 1>,
  ): Promise<RoadmapDocument | null> {
    const update: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) {
      update['$set'] = setFields;
    }
    if (Object.keys(unsetFields).length > 0) {
      update['$unset'] = unsetFields;
    }
    return RoadmapModel.findOneAndUpdate({ _id: id, userId }, update, {
      new: true,
      runValidators: true,
    }).exec();
  },

  deleteByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<RoadmapDocument | null> {
    return RoadmapModel.findOneAndDelete(
      { _id: id, userId },
      session ? { session } : undefined,
    ).exec();
  },
};
