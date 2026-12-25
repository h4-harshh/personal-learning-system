import type { Tag } from '@pls/shared-types';
import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface TagRecord {
  userId: Types.ObjectId;
  name: string;
  normalizedName: string;
  color?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type TagDocument = HydratedDocument<TagRecord>;

const tagSchema = new Schema<TagRecord>(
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
      maxlength: 50,
    },
    normalizedName: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    color: {
      type: String,
      trim: true,
      maxlength: 30,
    },
  },
  {
    timestamps: true,
  },
);

tagSchema.index({ userId: 1, normalizedName: 1 }, { unique: true });

export function toTagDto(doc: TagDocument): Tag {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    name: doc.name,
    ...(doc.color !== undefined ? { color: doc.color } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const TagModel: Model<TagRecord> =
  (mongoose.models['Tag'] as Model<TagRecord> | undefined) ??
  mongoose.model<TagRecord>('Tag', tagSchema);
