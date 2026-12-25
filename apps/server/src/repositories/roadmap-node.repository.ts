import type { RoadmapNodeStatus, RoadmapNodeType } from '@pls/shared-types';
import type { ClientSession, Types } from 'mongoose';
import { RoadmapNodeModel, type RoadmapNodeDocument } from '../models/roadmap-node.model.js';

export const roadmapNodeRepository = {
  findAllByRoadmapAndUser(
    roadmapId: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<RoadmapNodeDocument[]> {
    return RoadmapNodeModel.find({ roadmapId, userId }, null, session ? { session } : undefined)
      .sort({ position: 1, createdAt: 1 })
      .exec();
  },

  findByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<RoadmapNodeDocument | null> {
    return RoadmapNodeModel.findOne(
      { _id: id, userId },
      null,
      session ? { session } : undefined,
    ).exec();
  },

  findManyByIdsAndUser(
    ids: Types.ObjectId[],
    userId: Types.ObjectId,
  ): Promise<RoadmapNodeDocument[]> {
    if (ids.length === 0) {
      return Promise.resolve([]);
    }
    return RoadmapNodeModel.find({ _id: { $in: ids }, userId }).exec();
  },

  countOwnedByIds(ids: Types.ObjectId[], userId: Types.ObjectId): Promise<number> {
    if (ids.length === 0) {
      return Promise.resolve(0);
    }
    return RoadmapNodeModel.countDocuments({ _id: { $in: ids }, userId }).exec();
  },

  create(data: {
    userId: Types.ObjectId;
    roadmapId: Types.ObjectId;
    title: string;
    description?: string;
    parentId: Types.ObjectId | null;
    type: RoadmapNodeType;
    status: RoadmapNodeStatus;
    position: number;
    estimatedDurationMinutes: number | null;
  }): Promise<RoadmapNodeDocument> {
    return RoadmapNodeModel.create(data);
  },

  updateByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    setFields: Record<string, unknown>,
    unsetFields: Record<string, 1>,
  ): Promise<RoadmapNodeDocument | null> {
    const update: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) {
      update['$set'] = setFields;
    }
    if (Object.keys(unsetFields).length > 0) {
      update['$unset'] = unsetFields;
    }
    return RoadmapNodeModel.findOneAndUpdate({ _id: id, userId }, update, {
      new: true,
      runValidators: true,
    }).exec();
  },

  async deleteManyByIdsAndUser(
    ids: Types.ObjectId[],
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await RoadmapNodeModel.deleteMany(
      { _id: { $in: ids }, userId },
      session ? { session } : undefined,
    ).exec();
  },

  async deleteAllByRoadmapAndUser(
    roadmapId: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    await RoadmapNodeModel.deleteMany(
      { roadmapId, userId },
      session ? { session } : undefined,
    ).exec();
  },
};
