import type {
  RoadmapNode,
  RoadmapNodeStatus,
  RoadmapNodeType,
} from '@pls/shared-types';
import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface RoadmapNodeRecord {
  userId: Types.ObjectId;
  roadmapId: Types.ObjectId;
  title: string;
  description?: string;
  parentId: Types.ObjectId | null;
  type: RoadmapNodeType;
  status: RoadmapNodeStatus;
  position: number;
  estimatedDurationMinutes: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export type RoadmapNodeDocument = HydratedDocument<RoadmapNodeRecord>;

const roadmapNodeSchema = new Schema<RoadmapNodeRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    roadmapId: {
      type: Schema.Types.ObjectId,
      ref: 'Roadmap',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: 'RoadmapNode',
      default: null,
    },
    type: {
      type: String,
      enum: ['section', 'topic', 'subtopic'],
      required: true,
      default: 'topic',
    },
    status: {
      type: String,
      enum: ['not_started', 'in_progress', 'completed', 'skipped'],
      required: true,
      default: 'not_started',
    },
    position: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    estimatedDurationMinutes: {
      type: Number,
      min: 0,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

roadmapNodeSchema.index({ userId: 1, roadmapId: 1, parentId: 1, position: 1 });

export function toRoadmapNodeDto(doc: RoadmapNodeDocument): RoadmapNode {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    roadmapId: doc.roadmapId.toString(),
    title: doc.title,
    ...(doc.description !== undefined ? { description: doc.description } : {}),
    parentId: doc.parentId ? doc.parentId.toString() : null,
    type: doc.type,
    status: doc.status,
    position: doc.position,
    estimatedDurationMinutes: doc.estimatedDurationMinutes,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const RoadmapNodeModel: Model<RoadmapNodeRecord> =
  (mongoose.models['RoadmapNode'] as Model<RoadmapNodeRecord> | undefined) ??
  mongoose.model<RoadmapNodeRecord>('RoadmapNode', roadmapNodeSchema);
