import type { Revision, RevisionSourceType, RevisionStatus } from '@pls/shared-types';
import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface RevisionRecord {
  userId: Types.ObjectId;
  sourceType: RevisionSourceType;
  taskId: Types.ObjectId | null;
  roadmapNodeId: Types.ObjectId | null;
  sourceTitle: string;
  revisionNumber: number;
  intervalDays: number;
  scheduledDate: Date;
  status: RevisionStatus;
  completedAt: Date | null;
  scheduleFinished: boolean;
  intervalsSnapshot?: number[];
  createdAt: Date;
  updatedAt: Date;
}

export type RevisionDocument = HydratedDocument<RevisionRecord>;

const revisionSchema = new Schema<RevisionRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sourceType: {
      type: String,
      enum: ['task', 'roadmap_node'],
      required: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    roadmapNodeId: {
      type: Schema.Types.ObjectId,
      ref: 'RoadmapNode',
      default: null,
    },
    sourceTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    revisionNumber: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
    },
    intervalDays: {
      type: Number,
      required: true,
      min: 1,
      max: 365,
    },
    scheduledDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'completed', 'cancelled'],
      required: true,
      default: 'pending',
    },
    completedAt: {
      type: Date,
      default: null,
    },
    scheduleFinished: {
      type: Boolean,
      required: true,
      default: false,
    },
    intervalsSnapshot: {
      type: [Number],
      default: undefined,
    },
  },
  {
    timestamps: true,
  },
);

// Query Today / Overdue / Upcoming / Completed / Calendar date ranges per user
revisionSchema.index({ userId: 1, status: 1, scheduledDate: 1 });

// Prevent duplicate active (pending) revision schedules for the same task or roadmap node
revisionSchema.index(
  { userId: 1, taskId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'pending', taskId: { $type: 'objectId' } },
  },
);
revisionSchema.index(
  { userId: 1, roadmapNodeId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'pending', roadmapNodeId: { $type: 'objectId' } },
  },
);

export function toRevisionDto(doc: RevisionDocument): Revision {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    sourceType: doc.sourceType,
    taskId: doc.taskId ? doc.taskId.toString() : null,
    roadmapNodeId: doc.roadmapNodeId ? doc.roadmapNodeId.toString() : null,
    sourceTitle: doc.sourceTitle,
    revisionNumber: doc.revisionNumber,
    intervalDays: doc.intervalDays,
    scheduledDate: doc.scheduledDate.toISOString(),
    status: doc.status,
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : null,
    scheduleFinished: doc.scheduleFinished,
    ...(doc.intervalsSnapshot?.length ? { intervalsSnapshot: doc.intervalsSnapshot } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const RevisionModel: Model<RevisionRecord> =
  (mongoose.models['Revision'] as Model<RevisionRecord> | undefined) ??
  mongoose.model<RevisionRecord>('Revision', revisionSchema);
