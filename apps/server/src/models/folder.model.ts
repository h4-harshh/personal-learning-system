import type { Folder } from '@pls/shared-types';
import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface FolderRecord {
  userId: Types.ObjectId;
  name: string;
  description?: string;
  parentId: Types.ObjectId | null;
  color?: string;
  icon?: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

export type FolderDocument = HydratedDocument<FolderRecord>;

const folderSchema = new Schema<FolderRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: 'Folder',
      default: null,
    },
    color: {
      type: String,
      trim: true,
      maxlength: 30,
    },
    icon: {
      type: String,
      trim: true,
      maxlength: 50,
    },
    position: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  },
);

folderSchema.index({ userId: 1, parentId: 1, position: 1, name: 1 });

export function toFolderDto(doc: FolderDocument): Folder {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    name: doc.name,
    ...(doc.description !== undefined ? { description: doc.description } : {}),
    parentId: doc.parentId ? doc.parentId.toString() : null,
    ...(doc.color !== undefined ? { color: doc.color } : {}),
    ...(doc.icon !== undefined ? { icon: doc.icon } : {}),
    position: doc.position,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const FolderModel: Model<FolderRecord> =
  (mongoose.models['Folder'] as Model<FolderRecord> | undefined) ??
  mongoose.model<FolderRecord>('Folder', folderSchema);
