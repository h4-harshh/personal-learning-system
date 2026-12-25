import type { Roadmap, RoadmapStatus } from '@pls/shared-types';
import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface RoadmapRecord {
  userId: Types.ObjectId;
  title: string;
  description?: string;
  category?: string;
  color?: string;
  status: RoadmapStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type RoadmapDocument = HydratedDocument<RoadmapRecord>;

const roadmapSchema = new Schema<RoadmapRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 150,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    category: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    color: {
      type: String,
      trim: true,
      maxlength: 30,
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'archived'],
      required: true,
      default: 'active',
    },
  },
  {
    timestamps: true,
  },
);

roadmapSchema.index({ userId: 1, status: 1, updatedAt: -1 });

export function toRoadmapDto(doc: RoadmapDocument): Roadmap {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    title: doc.title,
    ...(doc.description !== undefined ? { description: doc.description } : {}),
    ...(doc.category !== undefined ? { category: doc.category } : {}),
    ...(doc.color !== undefined ? { color: doc.color } : {}),
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const RoadmapModel: Model<RoadmapRecord> =
  (mongoose.models['Roadmap'] as Model<RoadmapRecord> | undefined) ??
  mongoose.model<RoadmapRecord>('Roadmap', roadmapSchema);
