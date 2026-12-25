import type { ClientSession, Types } from 'mongoose';
import { FolderModel, type FolderDocument } from '../models/folder.model.js';

export const folderRepository = {
  findAllByUser(userId: Types.ObjectId): Promise<FolderDocument[]> {
    return FolderModel.find({ userId }).sort({ position: 1, name: 1, createdAt: 1 }).exec();
  },

  findByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<FolderDocument | null> {
    return FolderModel.findOne({ _id: id, userId }, null, session ? { session } : undefined).exec();
  },

  countOwnedByIds(ids: Types.ObjectId[], userId: Types.ObjectId): Promise<number> {
    if (ids.length === 0) {
      return Promise.resolve(0);
    }
    return FolderModel.countDocuments({ _id: { $in: ids }, userId }).exec();
  },

  create(data: {
    userId: Types.ObjectId;
    name: string;
    description?: string;
    parentId: Types.ObjectId | null;
    color?: string;
    icon?: string;
    position: number;
  }): Promise<FolderDocument> {
    return FolderModel.create(data);
  },

  updateByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    setFields: Record<string, unknown>,
    unsetFields: Record<string, 1>,
  ): Promise<FolderDocument | null> {
    const update: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) {
      update['$set'] = setFields;
    }
    if (Object.keys(unsetFields).length > 0) {
      update['$unset'] = unsetFields;
    }
    return FolderModel.findOneAndUpdate({ _id: id, userId }, update, {
      new: true,
      runValidators: true,
    }).exec();
  },

  async reparentChildren(
    userId: Types.ObjectId,
    oldParentId: Types.ObjectId,
    newParentId: Types.ObjectId | null,
    session?: ClientSession,
  ): Promise<void> {
    await FolderModel.updateMany(
      { userId, parentId: oldParentId },
      { $set: { parentId: newParentId } },
      session ? { session } : undefined,
    ).exec();
  },

  deleteByIdAndUser(
    id: Types.ObjectId,
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<FolderDocument | null> {
    return FolderModel.findOneAndDelete(
      { _id: id, userId },
      session ? { session } : undefined,
    ).exec();
  },
};
