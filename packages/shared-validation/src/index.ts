import { APP_CONFIG } from '@pls/config';
import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(APP_CONFIG.pagination.defaultPage),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(APP_CONFIG.pagination.maxLimit)
    .default(APP_CONFIG.pagination.defaultLimit),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const apiErrorPayloadSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
});

export const healthCheckDataSchema = z.object({
  status: z.literal('ok'),
  service: z.string().min(1),
  environment: z.string().min(1),
  timestamp: z.string().datetime(),
  uptimeSeconds: z.number().nonnegative(),
  database: z.object({
    status: z.enum(['connected', 'disconnected', 'connecting', 'disconnecting']),
  }),
});

export const themePreferenceSchema = z.enum(['light', 'dark', 'system']);

export const userPreferencesSchema = z.object({
  timezone: z.string().trim().min(1).max(100),
  theme: themePreferenceSchema,
  revisionIntervals: z
    .array(z.number().int().min(1).max(365))
    .min(1)
    .max(20)
    .refine((vals) => new Set(vals).size === vals.length, {
      message: 'Revision intervals must not contain duplicates',
    }),
  dailySummaryEnabled: z.boolean(),
  dailySummaryTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'dailySummaryTime must be in HH:mm format'),
  notificationsEnabled: z.boolean(),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  timezone: z.string().trim().min(1).max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(1).optional(),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
  })
  .strict();

export const updatePreferencesSchema = userPreferencesSchema.partial().strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;

// --- Milestone 3: Core Productivity Domain ---

const objectIdStringSchema = z.string().trim().min(1, 'Identifier cannot be empty');

// Folders
export const createFolderSchema = z
  .object({
    name: z.string().trim().min(1, 'Folder name is required').max(100),
    description: z.string().trim().max(500).optional(),
    parentId: objectIdStringSchema.nullable().optional(),
    color: z.string().trim().max(30).optional(),
    icon: z.string().trim().max(50).optional(),
    position: z.number().int().min(0).max(100_000).optional(),
  })
  .strict();

export const updateFolderSchema = z
  .object({
    name: z.string().trim().min(1, 'Folder name cannot be empty').max(100).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    parentId: objectIdStringSchema.nullable().optional(),
    color: z.string().trim().max(30).nullable().optional(),
    icon: z.string().trim().max(50).nullable().optional(),
    position: z.number().int().min(0).max(100_000).optional(),
  })
  .strict();

export const listFoldersQuerySchema = z.object({
  tree: z
    .enum(['true', 'false'])
    .optional()
    .transform((val) => val === 'true'),
});

// Tags
export const createTagSchema = z
  .object({
    name: z.string().trim().min(1, 'Tag name is required').max(50),
    color: z.string().trim().max(30).optional(),
  })
  .strict();

export const updateTagSchema = z
  .object({
    name: z.string().trim().min(1, 'Tag name cannot be empty').max(50).optional(),
    color: z.string().trim().max(30).nullable().optional(),
  })
  .strict();

// Tasks
export const taskStatusSchema = z.enum(['todo', 'in_progress', 'completed', 'cancelled']);
export const taskPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);
export const recurrenceFrequencySchema = z.enum(['daily', 'weekly', 'monthly', 'custom']);

export const taskRecurrenceSchema = z
  .object({
    frequency: recurrenceFrequencySchema,
    interval: z.number().int().min(1).max(365).default(1),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    endDate: z.string().datetime().nullable().optional(),
  })
  .strict();

function hasValidDateRange(startDate?: string | null, dueDate?: string | null): boolean {
  if (!startDate || !dueDate) {
    return true;
  }
  return new Date(dueDate).getTime() >= new Date(startDate).getTime();
}

export const createTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Task title is required').max(200),
    description: z.string().trim().max(5000).optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    startDate: z.string().datetime().nullable().optional(),
    dueDate: z.string().datetime().nullable().optional(),
    folderIds: z.array(objectIdStringSchema).max(50).optional(),
    tagIds: z.array(objectIdStringSchema).max(50).optional(),
    roadmapNodeIds: z.array(objectIdStringSchema).max(50).optional(),
    recurrence: taskRecurrenceSchema.nullable().optional(),
    estimatedDurationMinutes: z.number().int().min(0).max(100_800).nullable().optional(),
    actualDurationMinutes: z.number().int().min(0).max(100_800).nullable().optional(),
    position: z.number().int().min(0).max(100_000).optional(),
  })
  .strict()
  .refine((data) => hasValidDateRange(data.startDate, data.dueDate), {
    message: 'dueDate cannot be earlier than startDate',
    path: ['dueDate'],
  });

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Task title cannot be empty').max(200).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    startDate: z.string().datetime().nullable().optional(),
    dueDate: z.string().datetime().nullable().optional(),
    folderIds: z.array(objectIdStringSchema).max(50).optional(),
    tagIds: z.array(objectIdStringSchema).max(50).optional(),
    roadmapNodeIds: z.array(objectIdStringSchema).max(50).optional(),
    recurrence: taskRecurrenceSchema.nullable().optional(),
    estimatedDurationMinutes: z.number().int().min(0).max(100_800).nullable().optional(),
    actualDurationMinutes: z.number().int().min(0).max(100_800).nullable().optional(),
    position: z.number().int().min(0).max(100_000).optional(),
  })
  .strict()
  .refine((data) => hasValidDateRange(data.startDate, data.dueDate), {
    message: 'dueDate cannot be earlier than startDate',
    path: ['dueDate'],
  });

export const listTasksQuerySchema = paginationQuerySchema
  .extend({
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    folderId: objectIdStringSchema.optional(),
    tagId: objectIdStringSchema.optional(),
    roadmapNodeId: objectIdStringSchema.optional(),
    dueAfter: z.string().datetime().optional(),
    dueBefore: z.string().datetime().optional(),
    search: z.string().trim().max(200).optional(),
    sortBy: z
      .enum(['createdAt', 'updatedAt', 'dueDate', 'priority', 'position', 'title'])
      .default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .refine((data) => hasValidDateRange(data.dueAfter, data.dueBefore), {
    message: 'dueBefore cannot be earlier than dueAfter',
    path: ['dueBefore'],
  });

// Roadmaps
export const roadmapStatusSchema = z.enum(['active', 'completed', 'archived']);

export const createRoadmapSchema = z
  .object({
    title: z.string().trim().min(1, 'Roadmap title is required').max(150),
    description: z.string().trim().max(2000).optional(),
    category: z.string().trim().max(80).optional(),
    color: z.string().trim().max(30).optional(),
    status: roadmapStatusSchema.optional(),
  })
  .strict();

export const updateRoadmapSchema = z
  .object({
    title: z.string().trim().min(1, 'Roadmap title cannot be empty').max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    category: z.string().trim().max(80).nullable().optional(),
    color: z.string().trim().max(30).nullable().optional(),
    status: roadmapStatusSchema.optional(),
  })
  .strict();

// Roadmap Nodes
export const roadmapNodeTypeSchema = z.enum(['section', 'topic', 'subtopic']);
export const roadmapNodeStatusSchema = z.enum([
  'not_started',
  'in_progress',
  'completed',
  'skipped',
]);

export const createRoadmapNodeSchema = z
  .object({
    title: z.string().trim().min(1, 'Node title is required').max(200),
    description: z.string().trim().max(2000).optional(),
    parentId: objectIdStringSchema.nullable().optional(),
    type: roadmapNodeTypeSchema.optional(),
    status: roadmapNodeStatusSchema.optional(),
    position: z.number().int().min(0).max(100_000).optional(),
    estimatedDurationMinutes: z.number().int().min(0).max(100_800).nullable().optional(),
  })
  .strict();

export const updateRoadmapNodeSchema = z
  .object({
    title: z.string().trim().min(1, 'Node title cannot be empty').max(200).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    type: roadmapNodeTypeSchema.optional(),
    status: roadmapNodeStatusSchema.optional(),
    position: z.number().int().min(0).max(100_000).optional(),
    estimatedDurationMinutes: z.number().int().min(0).max(100_800).nullable().optional(),
  })
  .strict();

export const moveRoadmapNodeSchema = z
  .object({
    parentId: objectIdStringSchema.nullable().optional(),
    position: z.number().int().min(0).max(100_000),
  })
  .strict();

// Notes
export const createNoteSchema = z
  .object({
    title: z.string().trim().min(1, 'Note title is required').max(200),
    content: z.string().max(100_000).default(''),
    taskId: objectIdStringSchema.nullable().optional(),
    roadmapNodeId: objectIdStringSchema.nullable().optional(),
    folderIds: z.array(objectIdStringSchema).max(50).optional(),
    tagIds: z.array(objectIdStringSchema).max(50).optional(),
  })
  .strict()
  .refine((data) => Boolean(data.taskId || data.roadmapNodeId), {
    message: 'Note must be linked to at least a task or a roadmap topic',
  });

export const updateNoteSchema = z
  .object({
    title: z.string().trim().min(1, 'Note title cannot be empty').max(200).optional(),
    content: z.string().max(100_000).optional(),
    taskId: objectIdStringSchema.nullable().optional(),
    roadmapNodeId: objectIdStringSchema.nullable().optional(),
    folderIds: z.array(objectIdStringSchema).max(50).optional(),
    tagIds: z.array(objectIdStringSchema).max(50).optional(),
  })
  .strict();

export const listNotesQuerySchema = paginationQuerySchema.extend({
  taskId: objectIdStringSchema.optional(),
  roadmapNodeId: objectIdStringSchema.optional(),
  folderId: objectIdStringSchema.optional(),
  tagId: objectIdStringSchema.optional(),
  search: z.string().trim().max(200).optional(),
});

// Revisions
export const revisionSourceTypeSchema = z.enum(['task', 'roadmap_node']);
export const revisionStatusSchema = z.enum(['pending', 'completed', 'cancelled']);

export const createRevisionScheduleSchema = z
  .object({
    taskId: objectIdStringSchema.nullable().optional(),
    roadmapNodeId: objectIdStringSchema.nullable().optional(),
    startDate: z.string().datetime().optional(),
  })
  .strict()
  .refine(
    (data) => {
      const hasTask = Boolean(data.taskId);
      const hasNode = Boolean(data.roadmapNodeId);
      return (hasTask && !hasNode) || (!hasTask && hasNode);
    },
    {
      message: 'Revision schedule must target either a task or a roadmap topic',
    },
  );

export const rescheduleRevisionSchema = z
  .object({
    scheduledDate: z.string().datetime().optional(),
    snoozeDays: z.number().int().min(1).max(365).optional(),
  })
  .refine(
    (data) => {
      const hasDate = Boolean(data.scheduledDate);
      const hasSnooze = data.snoozeDays !== undefined;
      return (hasDate && !hasSnooze) || (!hasDate && hasSnooze);
    },
    {
      message: 'Provide either scheduledDate or snoozeDays',
    },
  );

export const listRevisionsQuerySchema = paginationQuerySchema
  .extend({
    status: revisionStatusSchema.optional(),
    sourceType: revisionSourceTypeSchema.optional(),
    taskId: objectIdStringSchema.optional(),
    roadmapNodeId: objectIdStringSchema.optional(),
    dueAfter: z.string().datetime().optional(),
    dueBefore: z.string().datetime().optional(),
    search: z.string().trim().min(1).max(200).optional(),
    sortBy: z
      .enum(['scheduledDate', 'createdAt', 'completedAt', 'revisionNumber'])
      .default('scheduledDate'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  })
  .refine((data) => hasValidDateRange(data.dueAfter, data.dueBefore), {
    message: 'dueBefore cannot be earlier than dueAfter',
    path: ['dueBefore'],
  });

// Import / Export
export const exportDataTypeSchema = z.enum(['tasks', 'roadmaps', 'notes', 'revisions']);
export const exportFormatSchema = z.enum(['csv', 'xlsx']);

export const exportQuerySchema = z.object({
  type: exportDataTypeSchema,
  format: exportFormatSchema.default('csv'),
});

export type CreateFolderInput = z.infer<typeof createFolderSchema>;
export type UpdateFolderInput = z.infer<typeof updateFolderSchema>;
export type CreateTagInput = z.infer<typeof createTagSchema>;
export type UpdateTagInput = z.infer<typeof updateTagSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ListTasksQueryInput = z.infer<typeof listTasksQuerySchema>;
export type CreateRoadmapInput = z.infer<typeof createRoadmapSchema>;
export type UpdateRoadmapInput = z.infer<typeof updateRoadmapSchema>;
export type CreateRoadmapNodeInput = z.infer<typeof createRoadmapNodeSchema>;
export type UpdateRoadmapNodeInput = z.infer<typeof updateRoadmapNodeSchema>;
export type MoveRoadmapNodeInput = z.infer<typeof moveRoadmapNodeSchema>;
export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type ListNotesQueryInput = z.infer<typeof listNotesQuerySchema>;
export type CreateRevisionScheduleInput = z.infer<typeof createRevisionScheduleSchema>;
export type RescheduleRevisionInput = z.infer<typeof rescheduleRevisionSchema>;
export type ListRevisionsQueryInput = z.infer<typeof listRevisionsQuerySchema>;
export type ExportQueryInput = z.infer<typeof exportQuerySchema>;
