import type { ClientSession, FilterQuery, SortOrder, Types } from 'mongoose';
import { TaskModel, type TaskDocument, type TaskRecord } from '../models/task.model.js';

export interface TaskListFilter {
  userId: Types.ObjectId;
  status?: string;
  priority?: string;
  folderId?: Types.ObjectId;
  tagId?: Types.ObjectId;
  roadmapNodeId?: Types.ObjectId;
  dueAfter?: Date;
  dueBefore?: Date;
  searchRegex?: RegExp;
}

export const taskRepository = {
  async findPaginated(
    filter: TaskListFilter,
    options: {
      page: number;
      limit: number;
      sortBy: string;
      sortOrder: 'asc' | 'desc';
    },
  ): Promise<{ items: TaskDocument[]; total: number }> {
    const query: FilterQuery<TaskRecord> = { userId: filter.userId };

    if (filter.status) {
      query.status = filter.status;
    }
    if (filter.priority) {
      query.priority = filter.priority;
    }
    if (filter.folderId) {
      query.folderIds = filter.folderId;
    }
    if (filter.tagId) {
      query.tagIds = filter.tagId;
    }
    if (filter.roadmapNodeId) {
      query.roadmapNodeIds = filter.roadmapNodeId;
    }
    if (filter.dueAfter || filter.dueBefore) {
      query.dueDate = {
        ...(filter.dueAfter ? { $gte: filter.dueAfter } : {}),
        ...(filter.dueBefore ? { $lte: filter.dueBefore } : {}),
      };
    }
    if (filter.searchRegex) {
      query.$or = [{ title: filter.searchRegex }, { description: filter.searchRegex }];
    }

    const direction: SortOrder = options.sortOrder === 'asc' ? 1 : -1;
    const skip = (options.page - 1) * options.limit;

    if (options.sortBy === 'priority') {
      const [aggResult, total] = await Promise.all([
        TaskModel.aggregate<TaskRecord & { _id: Types.ObjectId }>([
          { $match: query },
          {
            $addFields: {
              priorityRank: {
                $switch: {
                  branches: [
                    { case: { $eq: ['$priority', 'urgent'] }, then: 4 },
                    { case: { $eq: ['$priority', 'high'] }, then: 3 },
                    { case: { $eq: ['$priority', 'medium'] }, then: 2 },
                    { case: { $eq: ['$priority', 'low'] }, then: 1 },
                  ],
                  default: 0,
                },
              },
            },
          },
          { $sort: { priorityRank: direction, _id: direction } },
          { $skip: skip },
          { $limit: options.limit },
          { $project: { priorityRank: 0 } },
        ]).exec(),
        TaskModel.countDocuments(query).exec(),
      ]);

      return {
        items: aggResult.map((raw) => TaskModel.hydrate(raw)),
        total,
      };
    }

    const sort: Record<string, SortOrder> = {
      [options.sortBy]: direction,
      _id: direction,
    };

    const [items, total] = await Promise.all([
      TaskModel.find(query).sort(sort).skip(skip).limit(options.limit).exec(),
      TaskModel.countDocuments(query).exec(),
    ]);

    return { items, total };
  },

  findByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<TaskDocument | null> {
    return TaskModel.findOne({ _id: id, userId }, null, session ? { session } : undefined).exec();
  },

  findByRoadmapNodeIdAndUser(
    nodeId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskDocument[]> {
    return TaskModel.find({ userId, roadmapNodeIds: nodeId })
      .sort({ position: 1, createdAt: 1 })
      .exec();
  },

  create(data: Omit<TaskRecord, 'createdAt' | 'updatedAt'>): Promise<TaskDocument> {
    return TaskModel.create(data);
  },

  updateByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    setFields: Record<string, unknown>,
    unsetFields: Record<string, 1>,
    session?: ClientSession,
  ): Promise<TaskDocument | null> {
    const update: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) {
      update['$set'] = setFields;
    }
    if (Object.keys(unsetFields).length > 0) {
      update['$unset'] = unsetFields;
    }
    return TaskModel.findOneAndUpdate({ _id: id, userId }, update, {
      new: true,
      runValidators: true,
      ...(session ? { session } : {}),
    }).exec();
  },

  addRoadmapNodeLink(
    taskId: Types.ObjectId,
    nodeId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskDocument | null> {
    return TaskModel.findOneAndUpdate(
      { _id: taskId, userId },
      { $addToSet: { roadmapNodeIds: nodeId } },
      { new: true },
    ).exec();
  },

  removeRoadmapNodeLink(
    taskId: Types.ObjectId,
    nodeId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskDocument | null> {
    return TaskModel.findOneAndUpdate(
      { _id: taskId, userId },
      { $pull: { roadmapNodeIds: nodeId } },
      { new: true },
    ).exec();
  },

  async removeFolderReference(
    userId: Types.ObjectId,
    folderId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    await TaskModel.updateMany(
      { userId, folderIds: folderId },
      { $pull: { folderIds: folderId } },
      session ? { session } : undefined,
    ).exec();
  },

  async removeTagReference(
    userId: Types.ObjectId,
    tagId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    await TaskModel.updateMany(
      { userId, tagIds: tagId },
      { $pull: { tagIds: tagId } },
      session ? { session } : undefined,
    ).exec();
  },

  async removeRoadmapNodeReferences(
    userId: Types.ObjectId,
    nodeIds: Types.ObjectId[],
    session?: ClientSession,
  ): Promise<void> {
    if (nodeIds.length === 0) {
      return;
    }
    await TaskModel.updateMany(
      { userId, roadmapNodeIds: { $in: nodeIds } },
      { $pull: { roadmapNodeIds: { $in: nodeIds } } },
      session ? { session } : undefined,
    ).exec();
  },

  deleteByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<TaskDocument | null> {
    return TaskModel.findOneAndDelete(
      { _id: id, userId },
      session ? { session } : undefined,
    ).exec();
  },
};
