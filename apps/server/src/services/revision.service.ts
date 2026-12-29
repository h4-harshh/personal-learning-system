import { APP_CONFIG, DEFAULT_REVISION_SCHEDULE_INTERVALS } from '@pls/config';
import type { CompleteRevisionResult, PaginatedResponse, Revision, TaskPriority } from '@pls/shared-types';
import type {
  CreateRevisionScheduleInput,
  ListRevisionsQueryInput,
  RescheduleRevisionInput,
} from '@pls/shared-validation';
import type { ClientSession, Types } from 'mongoose';
import { withOptionalTransaction } from '../config/database.js';
import { toRevisionDto } from '../models/revision.model.js';
import { TaskModel } from '../models/task.model.js';
import { revisionRepository } from '../repositories/revision.repository.js';
import { roadmapNodeRepository } from '../repositories/roadmap-node.repository.js';
import { taskRepository } from '../repositories/task.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/app-error.js';
import { assertValidObjectId } from '../utils/object-id.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function addDays(baseDate: Date, days: number): Date {
  return new Date(baseDate.getTime() + days * MS_PER_DAY);
}

function isLegacyDefaultIntervals(intervals: readonly number[]): boolean {
  const legacy = APP_CONFIG.defaults.revisionIntervals;
  return (
    intervals.length === legacy.length &&
    intervals.every((value, index) => value === legacy[index])
  );
}

async function resolveUserScheduleIntervals(userId: Types.ObjectId): Promise<number[]> {
  const user = await userRepository.findById(userId.toString());
  const configured = user?.preferences?.revisionIntervals;
  if (!configured || configured.length === 0) {
    return [...DEFAULT_REVISION_SCHEDULE_INTERVALS];
  }
  if (user.revisionIntervalsCustomized === true) {
    return [...configured].sort((a, b) => a - b);
  }
  if (isLegacyDefaultIntervals(configured)) {
    const nextDefaults = [...DEFAULT_REVISION_SCHEDULE_INTERVALS];
    await userRepository.migrateLegacyRevisionIntervals(userId.toString(), nextDefaults);
    return nextDefaults;
  }
  return [...configured].sort((a, b) => a - b);
}

export const revisionService = {
  async list(
    userIdRaw: string,
    query: ListRevisionsQueryInput,
  ): Promise<PaginatedResponse<Revision>> {
    const userId = assertValidObjectId(userIdRaw, 'userId');

    const { items, total } = await revisionRepository.findPaginated(
      {
        userId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.sourceType ? { sourceType: query.sourceType } : {}),
        ...(query.taskId ? { taskId: assertValidObjectId(query.taskId, 'taskId') } : {}),
        ...(query.roadmapNodeId
          ? { roadmapNodeId: assertValidObjectId(query.roadmapNodeId, 'roadmapNodeId') }
          : {}),
        ...(query.dueAfter ? { dueAfter: new Date(query.dueAfter) } : {}),
        ...(query.dueBefore ? { dueBefore: new Date(query.dueBefore) } : {}),
        ...(query.search ? { search: query.search } : {}),
      },
      {
        page: query.page,
        limit: query.limit,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
      },
    );

    const taskIds = Array.from(
      new Set(
        items
          .map((item) => item.taskId?.toString())
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const priorityByTaskId = new Map<string, TaskPriority>();
    if (taskIds.length > 0) {
      const tasks = await TaskModel.find({ _id: { $in: taskIds }, userId })
        .select('_id priority')
        .lean()
        .exec();
      for (const t of tasks) {
        priorityByTaskId.set(t._id.toString(), t.priority as TaskPriority);
      }
    }

    return {
      items: items.map((item) => {
        const dto = toRevisionDto(item);
        if (dto.taskId) {
          dto.taskPriority = priorityByTaskId.get(dto.taskId) ?? null;
        }
        return dto;
      }),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  },

  async createSchedule(
    userIdRaw: string,
    input: CreateRevisionScheduleInput,
  ): Promise<Revision> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const baseDate = input.startDate ? new Date(input.startDate) : new Date();

    let sourceType: 'task' | 'roadmap_node';
    let taskId = null;
    let roadmapNodeId = null;
    let sourceTitle = '';

    if (input.taskId) {
      const validTaskId = assertValidObjectId(input.taskId, 'taskId');
      const task = await taskRepository.findByIdAndUser(validTaskId, userId);
      if (!task) {
        throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
      }
      sourceType = 'task';
      taskId = validTaskId;
      sourceTitle = task.title;
    } else if (input.roadmapNodeId) {
      const validNodeId = assertValidObjectId(input.roadmapNodeId, 'roadmapNodeId');
      const node = await roadmapNodeRepository.findByIdAndUser(validNodeId, userId);
      if (!node) {
        throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Roadmap topic not found');
      }
      sourceType = 'roadmap_node';
      roadmapNodeId = validNodeId;
      sourceTitle = node.title;
    } else {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Revision schedule must target either a task or a roadmap topic',
      );
    }

    const existingPending = await revisionRepository.findPendingBySource(userId, {
      taskId,
      roadmapNodeId,
    });
    if (existingPending) {
      throw new AppError(
        409,
        'REVISION_ALREADY_EXISTS',
        'An active revision schedule already exists for this item',
      );
    }

    const intervals = await resolveUserScheduleIntervals(userId);
    const firstInterval = intervals[0]!;
    const doc = await revisionRepository.create({
      userId,
      sourceType,
      taskId,
      roadmapNodeId,
      sourceTitle,
      revisionNumber: 1,
      intervalDays: firstInterval,
      scheduledDate: addDays(baseDate, firstInterval),
      status: 'pending',
      completedAt: null,
      scheduleFinished: false,
      intervalsSnapshot: intervals,
    });

    return toRevisionDto(doc);
  },

  async ensureScheduleForCompletedTask(
    userId: Types.ObjectId,
    task: { _id: Types.ObjectId; title: string; completedAt: Date | null },
    session?: ClientSession,
  ): Promise<Revision | null> {
    const existingHistory = await revisionRepository.findActiveOrCompletedBySource(
      userId,
      { taskId: task._id },
      session,
    );
    if (existingHistory) {
      return null;
    }

    const intervals = await resolveUserScheduleIntervals(userId);
    const firstInterval = intervals[0]!;
    const baseDate = task.completedAt ?? new Date();
    const doc = await revisionRepository.create(
      {
        userId,
        sourceType: 'task',
        taskId: task._id,
        roadmapNodeId: null,
        sourceTitle: task.title,
        revisionNumber: 1,
        intervalDays: firstInterval,
        scheduledDate: addDays(baseDate, firstInterval),
        status: 'pending',
        completedAt: null,
        scheduleFinished: false,
        intervalsSnapshot: intervals,
      },
      session,
    );

    return toRevisionDto(doc);
  },

  async complete(userIdRaw: string, revisionIdRaw: string): Promise<CompleteRevisionResult> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const revisionId = assertValidObjectId(revisionIdRaw, 'revisionId');

    return withOptionalTransaction(async (session) => {
      const existing = await revisionRepository.findByIdAndUser(revisionId, userId, session);
      if (!existing) {
        throw new AppError(404, 'REVISION_NOT_FOUND', 'Revision not found');
      }
      if (existing.status !== 'pending') {
        throw new AppError(
          409,
          'REVISION_ALREADY_PROCESSED',
          'Only pending revisions can be completed',
        );
      }

      const lowerPending = await revisionRepository.findLowerPendingRevision(
        userId,
        { taskId: existing.taskId, roadmapNodeId: existing.roadmapNodeId },
        existing.revisionNumber,
        session,
      );
      if (lowerPending) {
        throw new AppError(
          409,
          'OUT_OF_ORDER_REVISION',
          'Earlier revisions must be completed first',
        );
      }

      const completedAt = new Date();
      const intervals =
        existing.intervalsSnapshot && existing.intervalsSnapshot.length > 0
          ? existing.intervalsSnapshot
          : [...DEFAULT_REVISION_SCHEDULE_INTERVALS];
      const isFinal = existing.revisionNumber >= intervals.length;

      const updated = await revisionRepository.markCompleted(
        revisionId,
        userId,
        completedAt,
        isFinal,
        session,
      );
      if (!updated) {
        throw new AppError(
          409,
          'REVISION_ALREADY_PROCESSED',
          'Revision could not be completed because it is no longer pending',
        );
      }

      if (isFinal) {
        return {
          completedRevision: toRevisionDto(updated),
          nextRevision: null,
          scheduleFinished: true,
        };
      }

      const nextNumber = existing.revisionNumber + 1;
      const nextIntervalDays = intervals[existing.revisionNumber]!;
      const prevIntervalDays = intervals[existing.revisionNumber - 1]!;
      const deltaDays = Math.max(1, nextIntervalDays - prevIntervalDays);

      const nextDoc = await revisionRepository.create(
        {
          userId,
          sourceType: existing.sourceType,
          taskId: existing.taskId,
          roadmapNodeId: existing.roadmapNodeId,
          sourceTitle: existing.sourceTitle,
          revisionNumber: nextNumber,
          intervalDays: nextIntervalDays,
          scheduledDate: addDays(completedAt, deltaDays),
          status: 'pending',
          completedAt: null,
          scheduleFinished: false,
          intervalsSnapshot: intervals,
        },
        session,
      );

      return {
        completedRevision: toRevisionDto(updated),
        nextRevision: toRevisionDto(nextDoc),
        scheduleFinished: false,
      };
    });
  },

  async cancel(userIdRaw: string, revisionIdRaw: string): Promise<Revision> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const revisionId = assertValidObjectId(revisionIdRaw, 'revisionId');

    const existing = await revisionRepository.findByIdAndUser(revisionId, userId);
    if (!existing) {
      throw new AppError(404, 'REVISION_NOT_FOUND', 'Revision not found');
    }
    if (existing.status !== 'pending') {
      throw new AppError(
        409,
        'REVISION_ALREADY_PROCESSED',
        'Only pending revisions can be cancelled',
      );
    }

    const cancelled = await revisionRepository.markCancelled(revisionId, userId);
    if (!cancelled) {
      throw new AppError(409, 'REVISION_ALREADY_PROCESSED', 'Revision is no longer pending');
    }
    return toRevisionDto(cancelled);
  },

  async reschedule(
    userIdRaw: string,
    revisionIdRaw: string,
    input: RescheduleRevisionInput,
  ): Promise<Revision> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const revisionId = assertValidObjectId(revisionIdRaw, 'revisionId');

    const existing = await revisionRepository.findByIdAndUser(revisionId, userId);
    if (!existing) {
      throw new AppError(404, 'REVISION_NOT_FOUND', 'Revision not found');
    }
    if (existing.status !== 'pending') {
      throw new AppError(
        409,
        'REVISION_ALREADY_PROCESSED',
        'Only pending revisions can be rescheduled',
      );
    }

    const now = new Date();
    const nextScheduledDate = input.scheduledDate
      ? new Date(input.scheduledDate)
      : addDays(
          existing.scheduledDate.getTime() > now.getTime() ? existing.scheduledDate : now,
          input.snoozeDays ?? 1,
        );

    const updated = await revisionRepository.reschedule(revisionId, userId, nextScheduledDate);
    if (!updated) {
      throw new AppError(409, 'REVISION_ALREADY_PROCESSED', 'Revision is no longer pending');
    }
    return toRevisionDto(updated);
  },
};
