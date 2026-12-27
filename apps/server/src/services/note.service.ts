import type { Note, PaginatedResponse } from '@pls/shared-types';
import type {
  CreateNoteInput,
  ListNotesQueryInput,
  UpdateNoteInput,
} from '@pls/shared-validation';
import type { FilterQuery, Types } from 'mongoose';
import { toNoteDto, type NoteRecord } from '../models/note.model.js';
import { folderRepository } from '../repositories/folder.repository.js';
import { noteRepository } from '../repositories/note.repository.js';
import { roadmapNodeRepository } from '../repositories/roadmap-node.repository.js';
import { tagRepository } from '../repositories/tag.repository.js';
import { taskRepository } from '../repositories/task.repository.js';
import { AppError } from '../utils/app-error.js';
import { assertValidObjectId, dedupeObjectIds, escapeRegex } from '../utils/object-id.js';

async function validateFolderIds(
  userId: Types.ObjectId,
  rawIds: string[],
): Promise<Types.ObjectId[]> {
  const ids = dedupeObjectIds(rawIds, 'folderId');
  const count = await folderRepository.countOwnedByIds(ids, userId);
  if (count !== ids.length) {
    throw new AppError(400, 'INVALID_REFERENCE', 'One or more folders do not exist');
  }
  return ids;
}

async function validateTagIds(userId: Types.ObjectId, rawIds: string[]): Promise<Types.ObjectId[]> {
  const ids = dedupeObjectIds(rawIds, 'tagId');
  const count = await tagRepository.countOwnedByIds(ids, userId);
  if (count !== ids.length) {
    throw new AppError(400, 'INVALID_REFERENCE', 'One or more tags do not exist');
  }
  return ids;
}

async function resolveLinkedTaskId(
  userId: Types.ObjectId,
  rawTaskId: string | null | undefined,
): Promise<Types.ObjectId | null> {
  if (!rawTaskId) {
    return null;
  }
  const taskId = assertValidObjectId(rawTaskId, 'taskId');
  const task = await taskRepository.findByIdAndUser(taskId, userId);
  if (!task) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Linked task not found');
  }
  return taskId;
}

async function resolveLinkedRoadmapNodeId(
  userId: Types.ObjectId,
  rawNodeId: string | null | undefined,
): Promise<Types.ObjectId | null> {
  if (!rawNodeId) {
    return null;
  }
  const nodeId = assertValidObjectId(rawNodeId, 'roadmapNodeId');
  const node = await roadmapNodeRepository.findByIdAndUser(nodeId, userId);
  if (!node) {
    throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Linked roadmap topic not found');
  }
  return nodeId;
}

export const noteService = {
  async list(
    userIdRaw: string,
    query: ListNotesQueryInput,
  ): Promise<PaginatedResponse<Note>> {
    const userId = assertValidObjectId(userIdRaw, 'userId');

    const { items, total } = await noteRepository.findPaginated(
      {
        userId,
        ...(query.taskId ? { taskId: assertValidObjectId(query.taskId, 'taskId') } : {}),
        ...(query.roadmapNodeId
          ? { roadmapNodeId: assertValidObjectId(query.roadmapNodeId, 'roadmapNodeId') }
          : {}),
        ...(query.folderId ? { folderId: assertValidObjectId(query.folderId, 'folderId') } : {}),
        ...(query.tagId ? { tagId: assertValidObjectId(query.tagId, 'tagId') } : {}),
        ...(query.search ? { searchRegex: new RegExp(escapeRegex(query.search), 'i') } : {}),
      },
      {
        page: query.page,
        limit: query.limit,
      },
    );

    return {
      items: items.map(toNoteDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  },

  async getById(userIdRaw: string, noteIdRaw: string): Promise<Note> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const noteId = assertValidObjectId(noteIdRaw, 'noteId');

    const doc = await noteRepository.findByIdAndUser(noteId, userId);
    if (!doc) {
      throw new AppError(404, 'NOTE_NOT_FOUND', 'Note not found');
    }
    return toNoteDto(doc);
  },

  async create(userIdRaw: string, input: CreateNoteInput): Promise<Note> {
    const userId = assertValidObjectId(userIdRaw, 'userId');

    const [taskId, roadmapNodeId, folderIds, tagIds] = await Promise.all([
      resolveLinkedTaskId(userId, input.taskId),
      resolveLinkedRoadmapNodeId(userId, input.roadmapNodeId),
      validateFolderIds(userId, input.folderIds ?? []),
      validateTagIds(userId, input.tagIds ?? []),
    ]);

    if (!taskId && !roadmapNodeId) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Note must be linked to at least a task or a roadmap topic',
      );
    }

    const doc = await noteRepository.create({
      userId,
      title: input.title,
      content: input.content,
      taskId,
      roadmapNodeId,
      folderIds,
      tagIds,
    });

    return toNoteDto(doc);
  },

  async update(userIdRaw: string, noteIdRaw: string, input: UpdateNoteInput): Promise<Note> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const noteId = assertValidObjectId(noteIdRaw, 'noteId');

    const existing = await noteRepository.findByIdAndUser(noteId, userId);
    if (!existing) {
      throw new AppError(404, 'NOTE_NOT_FOUND', 'Note not found');
    }

    const setFields: Record<string, unknown> = {};
    if (input.title !== undefined) setFields['title'] = input.title;
    if (input.content !== undefined) setFields['content'] = input.content;

    let nextTaskId = existing.taskId;
    if (input.taskId !== undefined) {
      nextTaskId = await resolveLinkedTaskId(userId, input.taskId);
      setFields['taskId'] = nextTaskId;
    }

    let nextRoadmapNodeId = existing.roadmapNodeId;
    if (input.roadmapNodeId !== undefined) {
      nextRoadmapNodeId = await resolveLinkedRoadmapNodeId(userId, input.roadmapNodeId);
      setFields['roadmapNodeId'] = nextRoadmapNodeId;
    }

    if (input.folderIds !== undefined) {
      setFields['folderIds'] = await validateFolderIds(userId, input.folderIds);
    }
    if (input.tagIds !== undefined) {
      setFields['tagIds'] = await validateTagIds(userId, input.tagIds);
    }

    if (!nextTaskId && !nextRoadmapNodeId) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Note must remain linked to at least a task or a roadmap topic',
      );
    }

    if (Object.keys(setFields).length === 0) {
      return toNoteDto(existing);
    }

    const extraFilter: FilterQuery<NoteRecord> = {};
    if (setFields['taskId'] === null && setFields['roadmapNodeId'] === undefined) {
      extraFilter.roadmapNodeId = { $ne: null };
    } else if (setFields['roadmapNodeId'] === null && setFields['taskId'] === undefined) {
      extraFilter.taskId = { $ne: null };
    }

    const updated = await noteRepository.updateByIdAndUser(
      noteId,
      userId,
      setFields,
      extraFilter,
    );
    if (!updated) {
      const stillExists = await noteRepository.findByIdAndUser(noteId, userId);
      if (stillExists) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Note must remain linked to at least a task or a roadmap topic',
        );
      }
      throw new AppError(404, 'NOTE_NOT_FOUND', 'Note not found');
    }
    return toNoteDto(updated);
  },

  async delete(userIdRaw: string, noteIdRaw: string): Promise<{ deleted: boolean; id: string }> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const noteId = assertValidObjectId(noteIdRaw, 'noteId');

    const deleted = await noteRepository.deleteByIdAndUser(noteId, userId);
    if (!deleted) {
      throw new AppError(404, 'NOTE_NOT_FOUND', 'Note not found');
    }
    return { deleted: true, id: noteId.toString() };
  },
};
