import type { Note } from '@pls/shared-types';
import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface NoteRecord {
  userId: Types.ObjectId;
  title: string;
  content: string;
  taskId: Types.ObjectId | null;
  roadmapNodeId: Types.ObjectId | null;
  folderIds: Types.ObjectId[];
  tagIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export type NoteDocument = HydratedDocument<NoteRecord>;

const noteSchema = new Schema<NoteRecord>(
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
    content: {
      type: String,
      default: '',
      maxlength: 100_000,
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
    folderIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Folder' }],
      default: [],
    },
    tagIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Tag' }],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

noteSchema.index({ userId: 1, taskId: 1 });
noteSchema.index({ userId: 1, roadmapNodeId: 1 });
noteSchema.index({ userId: 1, folderIds: 1 });
noteSchema.index({ userId: 1, tagIds: 1 });

export function toNoteDto(doc: NoteDocument): Note {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    title: doc.title,
    content: doc.content,
    taskId: doc.taskId ? doc.taskId.toString() : null,
    roadmapNodeId: doc.roadmapNodeId ? doc.roadmapNodeId.toString() : null,
    folderIds: doc.folderIds.map((id) => id.toString()),
    tagIds: doc.tagIds.map((id) => id.toString()),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const NoteModel: Model<NoteRecord> =
  (mongoose.models['Note'] as Model<NoteRecord> | undefined) ??
  mongoose.model<NoteRecord>('Note', noteSchema);
