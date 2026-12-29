import type { PaginatedResponse, RoadmapNode, Task } from '@pls/shared-types';
import type {
  CreateTaskInput,
  ListTasksQueryInput,
  UpdateTaskInput,
} from '@pls/shared-validation';
import type { Types } from 'mongoose';
import { withOptionalTransaction } from '../config/database.js';
import { toRoadmapNodeDto } from '../models/roadmap-node.model.js';
import { toTaskDto, type TaskRecurrenceRecord } from '../models/task.model.js';
import { folderRepository } from '../repositories/folder.repository.js';
import { noteRepository } from '../repositories/note.repository.js';
import { revisionRepository } from '../repositories/revision.repository.js';
import { roadmapNodeRepository } from '../repositories/roadmap-node.repository.js';
import { tagRepository } from '../repositories/tag.repository.js';
import { taskRepository } from '../repositories/task.repository.js';
import { AppError } from '../utils/app-error.js';
import { assertValidObjectId, dedupeObjectIds, escapeRegex } from '../utils/object-id.js';
import { revisionService } from './revision.service.js';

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

async function validateRoadmapNodeIds(
  userId: Types.ObjectId,
  rawIds: string[],
): Promise<Types.ObjectId[]> {
  const ids = dedupeObjectIds(rawIds, 'roadmapNodeId');
  const count = await roadmapNodeRepository.countOwnedByIds(ids, userId);
  if (count !== ids.length) {
    throw new AppError(400, 'INVALID_REFERENCE', 'One or more roadmap topics do not exist');
  }
  return ids;
}

function toRecurrenceRecord(
  recurrence: CreateTaskInput['recurrence'],
): TaskRecurrenceRecord | null {
  if (!recurrence) {
    return null;
  }
  return {
    frequency: recurrence.frequency,
    interval: recurrence.interval,
    ...(recurrence.daysOfWeek ? { daysOfWeek: [...recurrence.daysOfWeek] } : {}),
    endDate: recurrence.endDate ? new Date(recurrence.endDate) : null,
  };
}

export const taskService = {
  async list(
    userIdRaw: string,
    query: ListTasksQueryInput,
  ): Promise<PaginatedResponse<Task>> {
    const userId = assertValidObjectId(userIdRaw, 'userId');

    const { items, total } = await taskRepository.findPaginated(
      {
        userId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.priority ? { priority: query.priority } : {}),
        ...(query.folderId ? { folderId: assertValidObjectId(query.folderId, 'folderId') } : {}),
        ...(query.tagId ? { tagId: assertValidObjectId(query.tagId, 'tagId') } : {}),
        ...(query.roadmapNodeId
          ? { roadmapNodeId: assertValidObjectId(query.roadmapNodeId, 'roadmapNodeId') }
          : {}),
        ...(query.dueAfter ? { dueAfter: new Date(query.dueAfter) } : {}),
        ...(query.dueBefore ? { dueBefore: new Date(query.dueBefore) } : {}),
        ...(query.search ? { searchRegex: new RegExp(escapeRegex(query.search), 'i') } : {}),
      },
      {
        page: query.page,
        limit: query.limit,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
      },
    );

    return {
      items: items.map(toTaskDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  },

  async getById(userIdRaw: string, taskIdRaw: string): Promise<Task> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const taskId = assertValidObjectId(taskIdRaw, 'taskId');
    const doc = await taskRepository.findByIdAndUser(taskId, userId);
    if (!doc) {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }
    return toTaskDto(doc);
  },

  async create(userIdRaw: string, input: CreateTaskInput): Promise<Task> {
    const userId = assertValidObjectId(userIdRaw, 'userId');

    const [folderIds, tagIds, roadmapNodeIds] = await Promise.all([
      validateFolderIds(userId, input.folderIds ?? []),
      validateTagIds(userId, input.tagIds ?? []),
      validateRoadmapNodeIds(userId, input.roadmapNodeIds ?? []),
    ]);

    const status = input.status ?? 'todo';
    const doc = await taskRepository.create({
      userId,
      title: input.title,
      ...(input.description !== undefined ? { description: input.description } : {}),
      status,
      priority: input.priority ?? 'medium',
      startDate: input.startDate ? new Date(input.startDate) : null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      completedAt: status === 'completed' ? new Date() : null,
      folderIds,
      tagIds,
      roadmapNodeIds,
      recurrence: toRecurrenceRecord(input.recurrence),
      estimatedDurationMinutes: input.estimatedDurationMinutes ?? null,
      actualDurationMinutes: input.actualDurationMinutes ?? null,
      position: input.position ?? 0,
    });

    return toTaskDto(doc);
  },

  async update(userIdRaw: string, taskIdRaw: string, input: UpdateTaskInput): Promise<Task> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const taskId = assertValidObjectId(taskIdRaw, 'taskId');

    const existing = await taskRepository.findByIdAndUser(taskId, userId);
    if (!existing) {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }

    const nextStartDate =
      input.startDate === undefined
        ? existing.startDate
        : input.startDate === null
          ? null
          : new Date(input.startDate);
    const nextDueDate =
      input.dueDate === undefined
        ? existing.dueDate
        : input.dueDate === null
          ? null
          : new Date(input.dueDate);

    if (nextStartDate && nextDueDate && nextDueDate.getTime() < nextStartDate.getTime()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'dueDate cannot be earlier than startDate');
    }

    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    if (input.title !== undefined) setFields['title'] = input.title;
    if (input.description === null) unsetFields['description'] = 1;
    else if (input.description !== undefined) setFields['description'] = input.description;

    if (input.priority !== undefined) setFields['priority'] = input.priority;
    if (input.position !== undefined) setFields['position'] = input.position;
    if (input.startDate !== undefined) setFields['startDate'] = nextStartDate;
    if (input.dueDate !== undefined) setFields['dueDate'] = nextDueDate;

    if (input.estimatedDurationMinutes !== undefined) {
      setFields['estimatedDurationMinutes'] = input.estimatedDurationMinutes;
    }
    if (input.actualDurationMinutes !== undefined) {
      setFields['actualDurationMinutes'] = input.actualDurationMinutes;
    }
    if (input.recurrence !== undefined) {
      setFields['recurrence'] = toRecurrenceRecord(input.recurrence);
    }

    if (input.status !== undefined) {
      setFields['status'] = input.status;
      if (input.status === 'completed' && existing.status !== 'completed') {
        setFields['completedAt'] = new Date();
      } else if (input.status !== 'completed' && existing.status === 'completed') {
        setFields['completedAt'] = null;
      }
    }

    if (input.folderIds !== undefined) {
      setFields['folderIds'] = await validateFolderIds(userId, input.folderIds);
    }
    if (input.tagIds !== undefined) {
      setFields['tagIds'] = await validateTagIds(userId, input.tagIds);
    }
    if (input.roadmapNodeIds !== undefined) {
      setFields['roadmapNodeIds'] = await validateRoadmapNodeIds(userId, input.roadmapNodeIds);
    }

    if (Object.keys(setFields).length === 0 && Object.keys(unsetFields).length === 0) {
      return toTaskDto(existing);
    }

    const isTransitioningToCompleted =
      input.status === 'completed' && existing.status !== 'completed';

    if (isTransitioningToCompleted) {
      return withOptionalTransaction(async (session) => {
        const updated = await taskRepository.updateByIdAndUser(
          taskId,
          userId,
          setFields,
          unsetFields,
          session,
        );
        if (!updated) {
          throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
        }

        await revisionService.ensureScheduleForCompletedTask(userId, updated, session);
        return toTaskDto(updated);
      });
    }

    const updated = await taskRepository.updateByIdAndUser(taskId, userId, setFields, unsetFields);
    if (!updated) {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }

    return toTaskDto(updated);
  },

  async delete(userIdRaw: string, taskIdRaw: string): Promise<{ deleted: boolean; id: string }> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const taskId = assertValidObjectId(taskIdRaw, 'taskId');

    return withOptionalTransaction(async (session) => {
      const deleted = await taskRepository.deleteByIdAndUser(taskId, userId, session);
      if (!deleted) {
        throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
      }

      await Promise.all([
        noteRepository.cleanupOnTaskDelete(userId, taskId, session),
        revisionRepository.cancelPendingByTask(userId, taskId, session),
      ]);
      return { deleted: true, id: taskId.toString() };
    });
  },

  async linkRoadmapNode(
    userIdRaw: string,
    taskIdRaw: string,
    nodeIdRaw: string,
  ): Promise<Task> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const taskId = assertValidObjectId(taskIdRaw, 'taskId');
    const nodeId = assertValidObjectId(nodeIdRaw, 'nodeId');

    const [task, node] = await Promise.all([
      taskRepository.findByIdAndUser(taskId, userId),
      roadmapNodeRepository.findByIdAndUser(nodeId, userId),
    ]);

    if (!task) {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }
    if (!node) {
      throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Roadmap topic not found');
    }

    const updated = await taskRepository.addRoadmapNodeLink(taskId, nodeId, userId);
    if (!updated) {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }
    return toTaskDto(updated);
  },

  async unlinkRoadmapNode(
    userIdRaw: string,
    taskIdRaw: string,
    nodeIdRaw: string,
  ): Promise<Task> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const taskId = assertValidObjectId(taskIdRaw, 'taskId');
    const nodeId = assertValidObjectId(nodeIdRaw, 'nodeId');

    const updated = await taskRepository.removeRoadmapNodeLink(taskId, nodeId, userId);
    if (!updated) {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }
    return toTaskDto(updated);
  },

  async listLinkedRoadmapNodes(userIdRaw: string, taskIdRaw: string): Promise<RoadmapNode[]> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const taskId = assertValidObjectId(taskIdRaw, 'taskId');

    const task = await taskRepository.findByIdAndUser(taskId, userId);
    if (!task) {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }

    const nodes = await roadmapNodeRepository.findManyByIdsAndUser(task.roadmapNodeIds, userId);
    return nodes.map(toRoadmapNodeDto);
  },

  async listTasksForRoadmapNode(userIdRaw: string, nodeIdRaw: string): Promise<Task[]> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const nodeId = assertValidObjectId(nodeIdRaw, 'nodeId');

    const node = await roadmapNodeRepository.findByIdAndUser(nodeId, userId);
    if (!node) {
      throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Roadmap topic not found');
    }

    const tasks = await taskRepository.findByRoadmapNodeIdAndUser(nodeId, userId);
    return tasks.map(toTaskDto);
  },
};
