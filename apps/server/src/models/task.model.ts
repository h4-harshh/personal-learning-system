import type {
  RecurrenceFrequency,
  Task,
  TaskPriority,
  TaskStatus,
} from '@pls/shared-types';
import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface TaskRecurrenceRecord {
  frequency: RecurrenceFrequency;
  interval: number;
  daysOfWeek?: number[];
  endDate?: Date | null;
}

export interface TaskRecord {
  userId: Types.ObjectId;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  startDate: Date | null;
  dueDate: Date | null;
  completedAt: Date | null;
  folderIds: Types.ObjectId[];
  tagIds: Types.ObjectId[];
  roadmapNodeIds: Types.ObjectId[];
  recurrence: TaskRecurrenceRecord | null;
  estimatedDurationMinutes: number | null;
  actualDurationMinutes: number | null;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

export type TaskDocument = HydratedDocument<TaskRecord>;

const taskRecurrenceSchema = new Schema<TaskRecurrenceRecord>(
  {
    frequency: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'custom'],
      required: true,
    },
    interval: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    daysOfWeek: {
      type: [Number],
      default: undefined,
    },
    endDate: {
      type: Date,
      default: null,
    },
  },
  { _id: false },
);

const taskSchema = new Schema<TaskRecord>(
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
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 5000,
    },
    status: {
      type: String,
      enum: ['todo', 'in_progress', 'completed', 'cancelled'],
      required: true,
      default: 'todo',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      required: true,
      default: 'medium',
    },
    startDate: {
      type: Date,
      default: null,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    folderIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Folder' }],
      default: [],
    },
    tagIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Tag' }],
      default: [],
    },
    roadmapNodeIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'RoadmapNode' }],
      default: [],
    },
    recurrence: {
      type: taskRecurrenceSchema,
      default: null,
    },
    estimatedDurationMinutes: {
      type: Number,
      min: 0,
      default: null,
    },
    actualDurationMinutes: {
      type: Number,
      min: 0,
      default: null,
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

taskSchema.index({ userId: 1, status: 1, dueDate: 1 });
taskSchema.index({ userId: 1, priority: 1 });
taskSchema.index({ userId: 1, folderIds: 1 });
taskSchema.index({ userId: 1, tagIds: 1 });
taskSchema.index({ userId: 1, roadmapNodeIds: 1 });

export function toTaskDto(doc: TaskDocument): Task {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    title: doc.title,
    ...(doc.description !== undefined ? { description: doc.description } : {}),
    status: doc.status,
    priority: doc.priority,
    startDate: doc.startDate ? doc.startDate.toISOString() : null,
    dueDate: doc.dueDate ? doc.dueDate.toISOString() : null,
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : null,
    folderIds: doc.folderIds.map((id) => id.toString()),
    tagIds: doc.tagIds.map((id) => id.toString()),
    roadmapNodeIds: doc.roadmapNodeIds.map((id) => id.toString()),
    recurrence: doc.recurrence
      ? {
          frequency: doc.recurrence.frequency,
          interval: doc.recurrence.interval,
          ...(doc.recurrence.daysOfWeek ? { daysOfWeek: [...doc.recurrence.daysOfWeek] } : {}),
          endDate: doc.recurrence.endDate ? doc.recurrence.endDate.toISOString() : null,
        }
      : null,
    estimatedDurationMinutes: doc.estimatedDurationMinutes,
    actualDurationMinutes: doc.actualDurationMinutes,
    position: doc.position,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const TaskModel: Model<TaskRecord> =
  (mongoose.models['Task'] as Model<TaskRecord> | undefined) ??
  mongoose.model<TaskRecord>('Task', taskSchema);
