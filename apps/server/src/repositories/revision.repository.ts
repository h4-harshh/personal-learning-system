import type { RevisionSourceType, RevisionStatus } from '@pls/shared-types';
import type { ClientSession, FilterQuery, SortOrder, Types } from 'mongoose';
import {
  RevisionModel,
  type RevisionDocument,
  type RevisionRecord,
} from '../models/revision.model.js';

export interface RevisionListFilter {
  userId: Types.ObjectId;
  status?: RevisionStatus;
  sourceType?: RevisionSourceType;
  taskId?: Types.ObjectId;
  roadmapNodeId?: Types.ObjectId;
  dueAfter?: Date;
  dueBefore?: Date;
  search?: string;
}

export const revisionRepository = {
  async findPaginated(
    filter: RevisionListFilter,
    options: {
      page: number;
      limit: number;
      sortBy: string;
      sortOrder: 'asc' | 'desc';
    },
  ): Promise<{ items: RevisionDocument[]; total: number }> {
    const query: FilterQuery<RevisionRecord> = { userId: filter.userId };

    if (filter.status) {
      query.status = filter.status;
    }
    if (filter.sourceType) {
      query.sourceType = filter.sourceType;
    }
    if (filter.taskId) {
      query.taskId = filter.taskId;
    }
    if (filter.roadmapNodeId) {
      query.roadmapNodeId = filter.roadmapNodeId;
    }
    if (filter.dueAfter || filter.dueBefore) {
      query.scheduledDate = {
        ...(filter.dueAfter ? { $gte: filter.dueAfter } : {}),
        ...(filter.dueBefore ? { $lte: filter.dueBefore } : {}),
      };
    }
    if (filter.search) {
      const escaped = filter.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.sourceTitle = { $regex: escaped, $options: 'i' };
    }

    const direction: SortOrder = options.sortOrder === 'asc' ? 1 : -1;
    const skip = (options.page - 1) * options.limit;
    const sort: Record<string, SortOrder> = {
      [options.sortBy]: direction,
      _id: direction,
    };

    const [items, total] = await Promise.all([
      RevisionModel.find(query).sort(sort).skip(skip).limit(options.limit).exec(),
      RevisionModel.countDocuments(query).exec(),
    ]);

    return { items, total };
  },

  findByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<RevisionDocument | null> {
    return RevisionModel.findOne({ _id: id, userId }, null, session ? { session } : undefined).exec();
  },

  findPendingBySource(
    userId: Types.ObjectId,
    source: { taskId?: Types.ObjectId | null; roadmapNodeId?: Types.ObjectId | null },
    session?: ClientSession,
  ): Promise<RevisionDocument | null> {
    const query: FilterQuery<RevisionRecord> = {
      userId,
      status: 'pending',
      ...(source.taskId ? { taskId: source.taskId } : { roadmapNodeId: source.roadmapNodeId }),
    };
    return RevisionModel.findOne(query, null, session ? { session } : undefined).exec();
  },

  findActiveOrCompletedBySource(
    userId: Types.ObjectId,
    source: { taskId?: Types.ObjectId | null; roadmapNodeId?: Types.ObjectId | null },
    session?: ClientSession,
  ): Promise<RevisionDocument | null> {
    const query: FilterQuery<RevisionRecord> = {
      userId,
      status: { $in: ['pending', 'completed'] },
      ...(source.taskId ? { taskId: source.taskId } : { roadmapNodeId: source.roadmapNodeId }),
    };
    return RevisionModel.findOne(query, null, session ? { session } : undefined).exec();
  },

  findLowerPendingRevision(
    userId: Types.ObjectId,
    source: { taskId?: Types.ObjectId | null; roadmapNodeId?: Types.ObjectId | null },
    revisionNumber: number,
    session?: ClientSession,
  ): Promise<RevisionDocument | null> {
    const query: FilterQuery<RevisionRecord> = {
      userId,
      status: 'pending',
      revisionNumber: { $lt: revisionNumber },
      ...(source.taskId ? { taskId: source.taskId } : { roadmapNodeId: source.roadmapNodeId }),
    };
    return RevisionModel.findOne(query, null, session ? { session } : undefined).exec();
  },

  async create(
    data: Omit<RevisionRecord, 'createdAt' | 'updatedAt'>,
    session?: ClientSession,
  ): Promise<RevisionDocument> {
    if (session) {
      const [created] = await RevisionModel.create([data], { session });
      return created!;
    }
    return RevisionModel.create(data);
  },

  markCompleted(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    completedAt: Date,
    scheduleFinished: boolean,
    session?: ClientSession,
  ): Promise<RevisionDocument | null> {
    return RevisionModel.findOneAndUpdate(
      { _id: id, userId, status: 'pending' },
      {
        $set: {
          status: 'completed',
          completedAt,
          scheduleFinished,
        },
      },
      { new: true, ...(session ? { session } : {}) },
    ).exec();
  },

  markCancelled(
    id: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<RevisionDocument | null> {
    return RevisionModel.findOneAndUpdate(
      { _id: id, userId, status: 'pending' },
      { $set: { status: 'cancelled' } },
      { new: true },
    ).exec();
  },

  reschedule(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    scheduledDate: Date,
  ): Promise<RevisionDocument | null> {
    return RevisionModel.findOneAndUpdate(
      { _id: id, userId, status: 'pending' },
      { $set: { scheduledDate } },
      { new: true },
    ).exec();
  },

  async cancelPendingByTask(
    userId: Types.ObjectId,
    taskId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<number> {
    const result = await RevisionModel.updateMany(
      { userId, taskId, status: 'pending' },
      { $set: { status: 'cancelled' } },
      session ? { session } : undefined,
    ).exec();
    return result.modifiedCount;
  },
};
