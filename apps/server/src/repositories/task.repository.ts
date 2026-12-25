import type { FilterQuery, SortOrder, Types } from 'mongoose';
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
    const sort: Record<string, SortOrder> = {
      [options.sortBy]: direction,
      _id: direction,
    };

    const skip = (options.page - 1) * options.limit;
    const [items, total] = await Promise.all([
      TaskModel.find(query).sort(sort).skip(skip).limit(options.limit).exec(),
      TaskModel.countDocuments(query).exec(),
    ]);

    return { items, total };
  },

  findByIdAndUser(id: Types.ObjectId, userId: Types.ObjectId): Promise<TaskDocument | null> {
    return TaskModel.findOne({ _id: id, userId }).exec();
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

  async removeFolderReference(userId: Types.ObjectId, folderId: Types.ObjectId): Promise<void> {
    await TaskModel.updateMany(
      { userId, folderIds: folderId },
      { $pull: { folderIds: folderId } },
    ).exec();
  },

  async removeTagReference(userId: Types.ObjectId, tagId: Types.ObjectId): Promise<void> {
    await TaskModel.updateMany({ userId, tagIds: tagId }, { $pull: { tagIds: tagId } }).exec();
  },

  async removeRoadmapNodeReferences(
    userId: Types.ObjectId,
    nodeIds: Types.ObjectId[],
  ): Promise<void> {
    if (nodeIds.length === 0) {
      return;
    }
    await TaskModel.updateMany(
      { userId, roadmapNodeIds: { $in: nodeIds } },
      { $pull: { roadmapNodeIds: { $in: nodeIds } } },
    ).exec();
  },

  deleteByIdAndUser(id: Types.ObjectId, userId: Types.ObjectId): Promise<TaskDocument | null> {
    return TaskModel.findOneAndDelete({ _id: id, userId }).exec();
  },
};
