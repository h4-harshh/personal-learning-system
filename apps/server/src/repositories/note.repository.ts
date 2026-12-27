import type { ClientSession, FilterQuery, Types } from 'mongoose';
import { NoteModel, type NoteDocument, type NoteRecord } from '../models/note.model.js';

export interface NoteListFilter {
  userId: Types.ObjectId;
  taskId?: Types.ObjectId;
  roadmapNodeId?: Types.ObjectId;
  folderId?: Types.ObjectId;
  tagId?: Types.ObjectId;
  searchRegex?: RegExp;
}

export const noteRepository = {
  async findPaginated(
    filter: NoteListFilter,
    options: { page: number; limit: number },
  ): Promise<{ items: NoteDocument[]; total: number }> {
    const query: FilterQuery<NoteRecord> = { userId: filter.userId };

    if (filter.taskId) {
      query.taskId = filter.taskId;
    }
    if (filter.roadmapNodeId) {
      query.roadmapNodeId = filter.roadmapNodeId;
    }
    if (filter.folderId) {
      query.folderIds = filter.folderId;
    }
    if (filter.tagId) {
      query.tagIds = filter.tagId;
    }
    if (filter.searchRegex) {
      query.$or = [{ title: filter.searchRegex }, { content: filter.searchRegex }];
    }

    const skip = (options.page - 1) * options.limit;
    const [items, total] = await Promise.all([
      NoteModel.find(query).sort({ updatedAt: -1, _id: -1 }).skip(skip).limit(options.limit).exec(),
      NoteModel.countDocuments(query).exec(),
    ]);

    return { items, total };
  },

  findByIdAndUser(id: Types.ObjectId, userId: Types.ObjectId): Promise<NoteDocument | null> {
    return NoteModel.findOne({ _id: id, userId }).exec();
  },

  create(data: {
    userId: Types.ObjectId;
    title: string;
    content: string;
    taskId: Types.ObjectId | null;
    roadmapNodeId: Types.ObjectId | null;
    folderIds: Types.ObjectId[];
    tagIds: Types.ObjectId[];
  }): Promise<NoteDocument> {
    return NoteModel.create(data);
  },

  updateByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    setFields: Record<string, unknown>,
    extraFilter: FilterQuery<NoteRecord> = {},
  ): Promise<NoteDocument | null> {
    return NoteModel.findOneAndUpdate(
      { _id: id, userId, ...extraFilter },
      { $set: setFields },
      { new: true, runValidators: true },
    ).exec();
  },

  deleteByIdAndUser(id: Types.ObjectId, userId: Types.ObjectId): Promise<NoteDocument | null> {
    return NoteModel.findOneAndDelete({ _id: id, userId }).exec();
  },

  async cleanupOnTaskDelete(
    userId: Types.ObjectId,
    taskId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    const opts = session ? { session } : undefined;
    await Promise.all([
      NoteModel.deleteMany({ userId, taskId, roadmapNodeId: null }, opts).exec(),
      NoteModel.updateMany(
        { userId, taskId, roadmapNodeId: { $ne: null } },
        { $set: { taskId: null } },
        opts,
      ).exec(),
    ]);
  },

  async cleanupOnRoadmapNodesDelete(
    userId: Types.ObjectId,
    nodeIds: Types.ObjectId[],
    session?: ClientSession,
  ): Promise<void> {
    if (nodeIds.length === 0) {
      return;
    }
    const opts = session ? { session } : undefined;
    await Promise.all([
      NoteModel.deleteMany({ userId, roadmapNodeId: { $in: nodeIds }, taskId: null }, opts).exec(),
      NoteModel.updateMany(
        { userId, roadmapNodeId: { $in: nodeIds }, taskId: { $ne: null } },
        { $set: { roadmapNodeId: null } },
        opts,
      ).exec(),
    ]);
  },

  async removeFolderReference(
    userId: Types.ObjectId,
    folderId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<void> {
    await NoteModel.updateMany(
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
    await NoteModel.updateMany(
      { userId, tagIds: tagId },
      { $pull: { tagIds: tagId } },
      session ? { session } : undefined,
    ).exec();
  },
};
