import type {
  ExportDataType,
  ExportFormat,
  ImportConfirmResult,
  ImportDuplicateInfo,
  ImportPreviewResult,
  ImportPreviewRow,
  ImportValidationError,
  RecurrenceFrequency,
  RoadmapNodeStatus,
  RoadmapNodeType,
  RoadmapStatus,
  TaskPriority,
  TaskStatus,
} from '@pls/shared-types';
import {
  recurrenceFrequencySchema,
  roadmapNodeStatusSchema,
  roadmapNodeTypeSchema,
  roadmapStatusSchema,
  taskPrioritySchema,
  taskStatusSchema,
} from '@pls/shared-validation';
import { Types } from 'mongoose';
import { withOptionalTransaction } from '../config/database.js';
import { FolderModel } from '../models/folder.model.js';
import { NoteModel } from '../models/note.model.js';
import { RevisionModel } from '../models/revision.model.js';
import { RoadmapNodeModel } from '../models/roadmap-node.model.js';
import { RoadmapModel } from '../models/roadmap.model.js';
import { TagModel } from '../models/tag.model.js';
import { TaskModel } from '../models/task.model.js';
import { AppError } from '../utils/app-error.js';
import { assertValidObjectId } from '../utils/object-id.js';
import {
  parseCsvBuffer,
  parseXlsxBuffer,
  serializeToCsv,
  serializeToXlsx,
  type ParsedSpreadsheet,
} from '../utils/spreadsheet.js';
import { revisionService } from './revision.service.js';

export const IMPORT_TEMPLATE_HEADERS = [
  'roadmap',
  'section',
  'topic',
  'subtopic',
  'taskTitle',
  'description',
  'priority',
  'status',
  'dueDate',
  'estimatedMinutes',
];

const HEADER_ALIASES: Record<string, string> = {
  id: 'id',
  roadmapid: 'roadmapId',
  roadmap: 'roadmap',
  roadmaptitle: 'roadmapTitle',
  roadmapdescription: 'roadmapDescription',
  roadmapcategory: 'roadmapCategory',
  roadmapstatus: 'roadmapStatus',
  roadmapcolor: 'roadmapColor',
  section: 'section',
  topic: 'topic',
  subtopic: 'subtopic',
  nodeid: 'nodeId',
  nodetitle: 'nodeTitle',
  nodedescription: 'nodeDescription',
  nodetype: 'nodeType',
  nodestatus: 'nodeStatus',
  parentid: 'parentId',
  parenttopic: 'parentTopic',
  position: 'position',
  tasktitle: 'taskTitle',
  task_title: 'taskTitle',
  title: 'title',
  description: 'description',
  priority: 'priority',
  status: 'status',
  startdate: 'startDate',
  start_date: 'startDate',
  duedate: 'dueDate',
  due_date: 'dueDate',
  completedat: 'completedAt',
  estimatedminutes: 'estimatedMinutes',
  estimated_minutes: 'estimatedMinutes',
  estimateddurationminutes: 'estimatedMinutes',
  actualdurationminutes: 'actualDurationMinutes',
  recurrencefrequency: 'recurrenceFrequency',
  recurrenceinterval: 'recurrenceInterval',
  folderids: 'folderIds',
  folders: 'folders',
  tagids: 'tagIds',
  tags: 'tags',
  roadmapnodeids: 'roadmapNodeIds',
  roadmaptopics: 'roadmapTopics',
  content: 'content',
  linkedtask: 'linkedTask',
  linkedtopic: 'linkedTopic',
  revisionnumber: 'revisionNumber',
  intervaldays: 'intervalDays',
  scheduleddate: 'scheduledDate',
};

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeHeader(raw: string): string {
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '');
  return HEADER_ALIASES[key] ?? raw.trim();
}

function normalizeTitleKey(value: string): string {
  return value.trim().toLowerCase();
}

function parseDateCell(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (DATE_ONLY_RE.test(trimmed)) {
    const parsed = new Date(`${trimmed}T09:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(trimmed)) {
      return parsed.toISOString();
    }
    return null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function parseSemicolonList(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

function buildNodeHierarchyKey(
  roadmapIdOrKey: string,
  parentIdOrKey: string | null,
  type: RoadmapNodeType,
  title: string,
): string {
  return `${roadmapIdOrKey}|${parentIdOrKey ?? 'root'}|${type}|${normalizeTitleKey(title)}`;
}

async function parseUploadedFile(
  file: { originalname: string; mimetype: string; buffer: Buffer },
): Promise<ParsedSpreadsheet> {
  const name = file.originalname.toLowerCase();
  if (name.endsWith('.csv') || file.mimetype === 'text/csv') {
    return parseCsvBuffer(file.buffer);
  }
  if (
    name.endsWith('.xlsx') ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return parseXlsxBuffer(file.buffer);
  }
  throw new AppError(
    400,
    'UNSUPPORTED_FILE_TYPE',
    'Only .csv and .xlsx files are supported',
  );
}

export const importExportService = {
  async getTemplate(format: ExportFormat): Promise<{
    buffer: Buffer;
    contentType: string;
    filename: string;
  }> {
    const exampleRows: Record<string, unknown>[] = [
      {
        roadmap: 'Distributed Systems',
        section: 'Consensus',
        topic: 'Raft',
        subtopic: 'Leader Election',
        taskTitle: 'Implement Raft leader election',
        description: 'Read Section 5.2 and write unit tests for randomized timeouts',
        priority: 'high',
        status: 'todo',
        dueDate: '2026-12-30',
        estimatedMinutes: 60,
      },
      {
        roadmap: '',
        section: '',
        topic: '',
        subtopic: '',
        taskTitle: 'Review weekly study goals',
        description: 'Standalone task without a roadmap',
        priority: 'medium',
        status: 'todo',
        dueDate: '2026-12-31',
        estimatedMinutes: 20,
      },
    ];

    if (format === 'xlsx') {
      const buffer = await serializeToXlsx('Learning Plan Template', IMPORT_TEMPLATE_HEADERS, exampleRows);
      return {
        buffer,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'learning-plan-template.xlsx',
      };
    }

    const buffer = serializeToCsv(IMPORT_TEMPLATE_HEADERS, exampleRows);
    return {
      buffer,
      contentType: 'text/csv; charset=utf-8',
      filename: 'learning-plan-template.csv',
    };
  },

  async previewImport(
    userIdRaw: string,
    file: { originalname: string; mimetype: string; buffer: Buffer },
  ): Promise<ImportPreviewResult> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const parsed = await parseUploadedFile(file);

    const normalizedHeaders = parsed.headers.map(normalizeHeader);
    const headerSet = new Set(normalizedHeaders);
    const errors: ImportValidationError[] = [];
    const duplicates: ImportDuplicateInfo[] = [];
    const rows: ImportPreviewRow[] = [];

    // Reject Notes & Revisions exports explicitly so they are never misparsed as Tasks
    if (headerSet.has('content') && (headerSet.has('linkedTask') || headerSet.has('linkedTopic'))) {
      errors.push({
        row: 1,
        column: 'title',
        message: 'Notes exports are read-only snapshots and cannot be imported as tasks or roadmaps',
      });
      return {
        valid: false,
        totalRows: parsed.rows.length,
        summary: { roadmapsToCreate: 0, topicsToCreate: 0, tasksToCreate: 0, duplicateCount: 0 },
        rows: [],
        errors,
        duplicates: [],
      };
    }

    if (
      headerSet.has('revisionNumber') &&
      headerSet.has('intervalDays') &&
      headerSet.has('scheduledDate')
    ) {
      errors.push({
        row: 1,
        column: 'revisionNumber',
        message: 'Revisions exports are read-only snapshots and cannot be imported',
      });
      return {
        valid: false,
        totalRows: parsed.rows.length,
        summary: { roadmapsToCreate: 0, topicsToCreate: 0, tasksToCreate: 0, duplicateCount: 0 },
        rows: [],
        errors,
        duplicates: [],
      };
    }

    const isRoadmapExportFormat =
      headerSet.has('roadmapTitle') && headerSet.has('nodeTitle') && !headerSet.has('taskTitle') && !headerSet.has('title');

    if (isRoadmapExportFormat) {
      return this.previewRoadmapExportImport(userId, parsed);
    }

    if (!headerSet.has('taskTitle') && !headerSet.has('title')) {
      errors.push({
        row: 1,
        column: 'taskTitle',
        message: 'Missing required column "taskTitle" (or "title")',
      });
      return {
        valid: false,
        totalRows: parsed.rows.length,
        summary: { roadmapsToCreate: 0, topicsToCreate: 0, tasksToCreate: 0, duplicateCount: 0 },
        rows: [],
        errors,
        duplicates: [],
      };
    }

    const [existingRoadmaps, existingNodes, existingTasks, existingFolders, existingTags] =
      await Promise.all([
        RoadmapModel.find({ userId }).select('title').lean().exec(),
        RoadmapNodeModel.find({ userId }).select('roadmapId parentId type title').lean().exec(),
        TaskModel.find({ userId }).select('title roadmapNodeIds').lean().exec(),
        FolderModel.find({ userId }).select('name').lean().exec(),
        TagModel.find({ userId }).select('name').lean().exec(),
      ]);

    const existingRoadmapByTitle = new Map(
      existingRoadmaps.map((r) => [normalizeTitleKey(r.title), r._id.toString()]),
    );
    const nodeToRoadmapTitle = new Map<string, string>();
    const roadmapTitleById = new Map(
      existingRoadmaps.map((r) => [r._id.toString(), normalizeTitleKey(r.title)]),
    );
    const existingNodeKeys = new Map<string, string>();
    for (const n of existingNodes) {
      const rmId = n.roadmapId.toString();
      const parentId = n.parentId ? n.parentId.toString() : null;
      const key = buildNodeHierarchyKey(rmId, parentId, n.type, n.title);
      existingNodeKeys.set(key, n._id.toString());
      const rmTitle = roadmapTitleById.get(rmId);
      if (rmTitle) nodeToRoadmapTitle.set(n._id.toString(), rmTitle);
    }

    const existingTaskKeys = new Set<string>();
    for (const t of existingTasks) {
      if (t.roadmapNodeIds.length === 0) {
        existingTaskKeys.add(`|${normalizeTitleKey(t.title)}`);
      } else {
        for (const nid of t.roadmapNodeIds) {
          const rmTitle = nodeToRoadmapTitle.get(nid.toString()) ?? '';
          existingTaskKeys.add(`${rmTitle}|${normalizeTitleKey(t.title)}`);
        }
      }
    }

    const ownedFolderIds = new Set(existingFolders.map((f) => f._id.toString()));
    const ownedTagIds = new Set(existingTags.map((t) => t._id.toString()));
    const ownedNodeIds = new Set(existingNodes.map((n) => n._id.toString()));

    const folderByName = new Map<string, string[]>();
    for (const f of existingFolders) {
      const k = normalizeTitleKey(f.name);
      folderByName.set(k, [...(folderByName.get(k) ?? []), f._id.toString()]);
    }
    const tagByName = new Map<string, string[]>();
    for (const t of existingTags) {
      const k = normalizeTitleKey(t.name);
      tagByName.set(k, [...(tagByName.get(k) ?? []), t._id.toString()]);
    }
    const nodeByName = new Map<string, string[]>();
    for (const n of existingNodes) {
      const k = normalizeTitleKey(n.title);
      nodeByName.set(k, [...(nodeByName.get(k) ?? []), n._id.toString()]);
    }

    const newRoadmapKeys = new Set<string>();
    const simulatedNodeIdByKey = new Map(existingNodeKeys);
    const newTopicKeys = new Set<string>();
    const seenTaskKeys = new Set<string>();

    for (const rawRow of parsed.rows) {
      const normalizedValues: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawRow.values)) {
        normalizedValues[normalizeHeader(k)] = v;
      }

      if (rawRow.formulaColumns.length > 0) {
        for (const col of rawRow.formulaColumns) {
          errors.push({
            row: rawRow.rowNumber,
            column: normalizeHeader(col),
            message: 'Spreadsheet formulas are not allowed',
          });
        }
      }

      const roadmap = (normalizedValues['roadmap'] ?? normalizedValues['roadmapTitle'])?.trim() || undefined;
      const section = normalizedValues['section']?.trim() || undefined;
      const topic = normalizedValues['topic']?.trim() || undefined;
      const subtopic = normalizedValues['subtopic']?.trim() || undefined;
      const taskTitle = (normalizedValues['taskTitle'] ?? normalizedValues['title'] ?? '').trim();
      const description = normalizedValues['description']?.trim() || undefined;
      const priorityRaw = normalizedValues['priority']?.trim().toLowerCase() || 'medium';
      const statusRaw = normalizedValues['status']?.trim().toLowerCase() || 'todo';
      const startDateRaw = normalizedValues['startDate']?.trim() || '';
      const dueDateRaw = normalizedValues['dueDate']?.trim() || '';
      const estRaw = normalizedValues['estimatedMinutes']?.trim() || '';
      const actualRaw = normalizedValues['actualDurationMinutes']?.trim() || '';
      const recFreqRaw = normalizedValues['recurrenceFrequency']?.trim().toLowerCase() || '';
      const recIntRaw = normalizedValues['recurrenceInterval']?.trim() || '';

      if (!taskTitle) {
        errors.push({ row: rawRow.rowNumber, column: 'taskTitle', message: 'taskTitle is required' });
      } else if (taskTitle.length > 200) {
        errors.push({
          row: rawRow.rowNumber,
          column: 'taskTitle',
          message: 'taskTitle must be at most 200 characters',
        });
      }

      if (description && description.length > 5000) {
        errors.push({
          row: rawRow.rowNumber,
          column: 'description',
          message: 'description must be at most 5000 characters',
        });
      }

      if ((section || topic || subtopic) && !roadmap) {
        errors.push({
          row: rawRow.rowNumber,
          column: 'roadmap',
          message: 'roadmap is required when section, topic, or subtopic is specified',
        });
      }

      if (subtopic && !topic && !section) {
        errors.push({
          row: rawRow.rowNumber,
          column: 'topic',
          message: 'topic or section is required when subtopic is specified',
        });
      }

      const priorityParsed = taskPrioritySchema.safeParse(priorityRaw);
      if (!priorityParsed.success) {
        errors.push({
          row: rawRow.rowNumber,
          column: 'priority',
          message: `Invalid priority "${priorityRaw}". Expected low, medium, high, or urgent`,
        });
      }

      const statusParsed = taskStatusSchema.safeParse(statusRaw);
      if (!statusParsed.success) {
        errors.push({
          row: rawRow.rowNumber,
          column: 'status',
          message: `Invalid status "${statusRaw}". Expected todo, in_progress, completed, or cancelled`,
        });
      }

      let startDateIso: string | undefined;
      if (startDateRaw) {
        const parsedStart = parseDateCell(startDateRaw);
        if (!parsedStart) {
          errors.push({
            row: rawRow.rowNumber,
            column: 'startDate',
            message: `Invalid startDate "${startDateRaw}". Use YYYY-MM-DD or ISO-8601 format`,
          });
        } else {
          startDateIso = parsedStart;
        }
      }

      let dueDateIso: string | undefined;
      if (dueDateRaw) {
        const parsedDate = parseDateCell(dueDateRaw);
        if (!parsedDate) {
          errors.push({
            row: rawRow.rowNumber,
            column: 'dueDate',
            message: `Invalid dueDate "${dueDateRaw}". Use YYYY-MM-DD or ISO-8601 format`,
          });
        } else {
          dueDateIso = parsedDate;
        }
      }

      if (startDateIso && dueDateIso && dueDateIso < startDateIso) {
        errors.push({
          row: rawRow.rowNumber,
          column: 'dueDate',
          message: 'dueDate cannot be earlier than startDate',
        });
      }

      let estimatedMinutes: number | undefined;
      if (estRaw) {
        const num = Number(estRaw);
        if (!Number.isInteger(num) || num < 0 || num > 100_800) {
          errors.push({
            row: rawRow.rowNumber,
            column: 'estimatedMinutes',
            message: 'estimatedMinutes must be an integer between 0 and 100800',
          });
        } else {
          estimatedMinutes = num;
        }
      }

      let actualDurationMinutes: number | undefined;
      if (actualRaw) {
        const num = Number(actualRaw);
        if (!Number.isInteger(num) || num < 0 || num > 100_800) {
          errors.push({
            row: rawRow.rowNumber,
            column: 'actualDurationMinutes',
            message: 'actualDurationMinutes must be an integer between 0 and 100800',
          });
        } else {
          actualDurationMinutes = num;
        }
      }

      let recurrenceFrequency: RecurrenceFrequency | undefined;
      let recurrenceInterval: number | undefined;
      if (recFreqRaw) {
        const recParsed = recurrenceFrequencySchema.safeParse(recFreqRaw);
        if (!recParsed.success) {
          errors.push({
            row: rawRow.rowNumber,
            column: 'recurrenceFrequency',
            message: `Invalid recurrenceFrequency "${recFreqRaw}"`,
          });
        } else {
          recurrenceFrequency = recParsed.data;
          const intervalNum = recIntRaw ? Number(recIntRaw) : 1;
          if (!Number.isInteger(intervalNum) || intervalNum < 1 || intervalNum > 365) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'recurrenceInterval',
              message: 'recurrenceInterval must be an integer between 1 and 365',
            });
          } else {
            recurrenceInterval = intervalNum;
          }
        }
      }

      // Resolve relationship IDs / names safely
      const folderIds: string[] = [];
      const rawFolderIds = parseSemicolonList(normalizedValues['folderIds']);
      const rawFolderNames = parseSemicolonList(normalizedValues['folders']);
      if (rawFolderIds.length > 0) {
        for (const id of rawFolderIds) {
          if (!ownedFolderIds.has(id)) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'folderIds',
              message: `Folder ID "${id}" not found in your workspace`,
            });
          } else {
            folderIds.push(id);
          }
        }
      } else if (rawFolderNames.length > 0) {
        for (const name of rawFolderNames) {
          const matches = folderByName.get(normalizeTitleKey(name)) ?? [];
          if (matches.length !== 1) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'folders',
              message: `Folder "${name}" could not be uniquely resolved; include folderIds`,
            });
          } else {
            folderIds.push(matches[0]!);
          }
        }
      }

      const tagIds: string[] = [];
      const rawTagIds = parseSemicolonList(normalizedValues['tagIds']);
      const rawTagNames = parseSemicolonList(normalizedValues['tags']);
      if (rawTagIds.length > 0) {
        for (const id of rawTagIds) {
          if (!ownedTagIds.has(id)) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'tagIds',
              message: `Tag ID "${id}" not found in your workspace`,
            });
          } else {
            tagIds.push(id);
          }
        }
      } else if (rawTagNames.length > 0) {
        for (const name of rawTagNames) {
          const matches = tagByName.get(normalizeTitleKey(name)) ?? [];
          if (matches.length !== 1) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'tags',
              message: `Tag "${name}" could not be uniquely resolved; include tagIds`,
            });
          } else {
            tagIds.push(matches[0]!);
          }
        }
      }

      const roadmapNodeIds: string[] = [];
      const rawNodeIds = parseSemicolonList(normalizedValues['roadmapNodeIds']);
      const rawTopicNames = parseSemicolonList(normalizedValues['roadmapTopics']);
      if (rawNodeIds.length > 0) {
        for (const id of rawNodeIds) {
          if (!ownedNodeIds.has(id)) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'roadmapNodeIds',
              message: `Roadmap node ID "${id}" not found in your workspace`,
            });
          } else {
            roadmapNodeIds.push(id);
          }
        }
      } else if (rawTopicNames.length > 0 && !roadmap) {
        for (const name of rawTopicNames) {
          const matches = nodeByName.get(normalizeTitleKey(name)) ?? [];
          if (matches.length !== 1) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'roadmapTopics',
              message: `Roadmap topic "${name}" could not be uniquely resolved; include roadmapNodeIds`,
            });
          } else {
            roadmapNodeIds.push(matches[0]!);
          }
        }
      }

      if (!taskTitle) continue;

      const effectiveRoadmapKey = roadmap
        ? normalizeTitleKey(roadmap)
        : roadmapNodeIds[0]
          ? (nodeToRoadmapTitle.get(roadmapNodeIds[0]) ?? '')
          : '';
      const taskKey = `${effectiveRoadmapKey}|${normalizeTitleKey(taskTitle)}`;
      let isDuplicateTask = false;

      if (seenTaskKeys.has(taskKey)) {
        isDuplicateTask = true;
        duplicates.push({
          row: rawRow.rowNumber,
          kind: 'in_file_task',
          title: taskTitle,
          message: `Duplicate task "${taskTitle}" within uploaded file`,
        });
      } else {
        seenTaskKeys.add(taskKey);
        if (existingTaskKeys.has(taskKey)) {
          isDuplicateTask = true;
          duplicates.push({
            row: rawRow.rowNumber,
            kind: 'existing_task',
            title: taskTitle,
            message: `Task "${taskTitle}" already exists in your workspace`,
          });
        }
      }

      // Only count new roadmaps & topics for non-duplicate task rows
      if (roadmap && !isDuplicateTask) {
        const rmTitleKey = normalizeTitleKey(roadmap);
        const existingRmId = existingRoadmapByTitle.get(rmTitleKey);
        const rmKey = existingRmId ?? `new-rm:${rmTitleKey}`;
        if (!existingRmId) {
          newRoadmapKeys.add(rmTitleKey);
        }

        let parentIdOrKey: string | null = null;
        if (section) {
          const secKey = buildNodeHierarchyKey(rmKey, null, 'section', section);
          let secId = simulatedNodeIdByKey.get(secKey);
          if (!secId) {
            secId = `new:${secKey}`;
            simulatedNodeIdByKey.set(secKey, secId);
            newTopicKeys.add(secKey);
          }
          parentIdOrKey = secId;
        }
        if (topic) {
          const topKey = buildNodeHierarchyKey(rmKey, parentIdOrKey, 'topic', topic);
          let topId = simulatedNodeIdByKey.get(topKey);
          if (!topId) {
            topId = `new:${topKey}`;
            simulatedNodeIdByKey.set(topKey, topId);
            newTopicKeys.add(topKey);
          }
          parentIdOrKey = topId;
        }
        if (subtopic) {
          const subKey = buildNodeHierarchyKey(rmKey, parentIdOrKey, 'subtopic', subtopic);
          let subId = simulatedNodeIdByKey.get(subKey);
          if (!subId) {
            subId = `new:${subKey}`;
            simulatedNodeIdByKey.set(subKey, subId);
            newTopicKeys.add(subKey);
          }
        }
      }

      rows.push({
        row: rawRow.rowNumber,
        ...(roadmap ? { roadmap } : {}),
        ...(section ? { section } : {}),
        ...(topic ? { topic } : {}),
        ...(subtopic ? { subtopic } : {}),
        taskTitle,
        ...(description ? { description } : {}),
        priority: (priorityParsed.success ? priorityParsed.data : 'medium') as TaskPriority,
        status: (statusParsed.success ? statusParsed.data : 'todo') as TaskStatus,
        ...(startDateIso ? { startDate: startDateIso } : {}),
        ...(dueDateIso ? { dueDate: dueDateIso } : {}),
        ...(estimatedMinutes !== undefined ? { estimatedMinutes } : {}),
        ...(actualDurationMinutes !== undefined ? { actualDurationMinutes } : {}),
        ...(recurrenceFrequency ? { recurrenceFrequency, recurrenceInterval } : {}),
        ...(folderIds.length > 0 ? { folderIds } : {}),
        ...(tagIds.length > 0 ? { tagIds } : {}),
        ...(roadmapNodeIds.length > 0 ? { roadmapNodeIds } : {}),
      });
    }

    const duplicateTaskRows = new Set(duplicates.map((d) => d.row));

    return {
      valid: errors.length === 0,
      totalRows: parsed.rows.length,
      summary: {
        roadmapsToCreate: newRoadmapKeys.size,
        topicsToCreate: newTopicKeys.size,
        tasksToCreate: rows.filter((r) => !duplicateTaskRows.has(r.row)).length,
        duplicateCount: duplicates.length,
      },
      rows,
      errors,
      duplicates,
    };
  },

  async previewRoadmapExportImport(
    userId: Types.ObjectId,
    parsed: ParsedSpreadsheet,
  ): Promise<ImportPreviewResult> {
    const errors: ImportValidationError[] = [];
    const duplicates: ImportDuplicateInfo[] = [];
    const rows: ImportPreviewRow[] = [];

    const [existingRoadmaps, existingNodes] = await Promise.all([
      RoadmapModel.find({ userId }).select('title').lean().exec(),
      RoadmapNodeModel.find({ userId }).select('roadmapId parentId type title').lean().exec(),
    ]);

    const existingRoadmapById = new Map(existingRoadmaps.map((r) => [r._id.toString(), r]));
    const existingRoadmapByTitle = new Map(
      existingRoadmaps.map((r) => [normalizeTitleKey(r.title), r._id.toString()]),
    );
    const existingNodeById = new Map(existingNodes.map((n) => [n._id.toString(), n]));
    const existingNodeKeys = new Map<string, string>();
    for (const n of existingNodes) {
      const key = buildNodeHierarchyKey(
        n.roadmapId.toString(),
        n.parentId ? n.parentId.toString() : null,
        n.type,
        n.title,
      );
      existingNodeKeys.set(key, n._id.toString());
    }

    const fileNodeIds = new Set<string>();
    const fileParentByNodeId = new Map<string, string>();
    for (const rawRow of parsed.rows) {
      const norm: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawRow.values)) {
        norm[normalizeHeader(k)] = v;
      }
      const nid = norm['nodeId']?.trim();
      const pid = norm['parentId']?.trim();
      if (nid) {
        fileNodeIds.add(nid);
        if (pid) fileParentByNodeId.set(nid, pid);
      }
    }

    const newRoadmaps = new Set<string>();
    const newTopics = new Set<string>();

    for (const rawRow of parsed.rows) {
      const norm: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawRow.values)) {
        norm[normalizeHeader(k)] = v;
      }

      if (rawRow.formulaColumns.length > 0) {
        for (const col of rawRow.formulaColumns) {
          errors.push({
            row: rawRow.rowNumber,
            column: normalizeHeader(col),
            message: 'Spreadsheet formulas are not allowed',
          });
        }
      }

      const roadmapId = norm['roadmapId']?.trim() || undefined;
      const roadmapTitle = norm['roadmapTitle']?.trim() ?? '';
      const roadmapDescription = norm['roadmapDescription']?.trim() || undefined;
      const roadmapCategory = norm['roadmapCategory']?.trim() || undefined;
      const roadmapStatusRaw = norm['roadmapStatus']?.trim().toLowerCase() || 'active';
      const roadmapColor = norm['roadmapColor']?.trim() || undefined;

      const nodeId = norm['nodeId']?.trim() || undefined;
      const nodeTitle = norm['nodeTitle']?.trim() || undefined;
      const nodeDescription = norm['nodeDescription']?.trim() || undefined;
      const nodeTypeRaw = norm['nodeType']?.trim().toLowerCase() || 'topic';
      const nodeStatusRaw = norm['nodeStatus']?.trim().toLowerCase() || 'not_started';
      const parentId = norm['parentId']?.trim() || undefined;
      const parentTopic = norm['parentTopic']?.trim() || undefined;
      const positionRaw = norm['position']?.trim() || '0';
      const estRaw = norm['estimatedMinutes']?.trim() || '';

      if (!roadmapTitle) {
        errors.push({ row: rawRow.rowNumber, column: 'roadmapTitle', message: 'roadmapTitle is required' });
      }

      const rmStatusParsed = roadmapStatusSchema.safeParse(roadmapStatusRaw);
      if (!rmStatusParsed.success) {
        errors.push({
          row: rawRow.rowNumber,
          column: 'roadmapStatus',
          message: `Invalid roadmapStatus "${roadmapStatusRaw}"`,
        });
      }

      let nodeType: RoadmapNodeType = 'topic';
      let nodeStatus: RoadmapNodeStatus = 'not_started';
      let position = 0;
      let estimatedMinutes: number | undefined;

      if (nodeTitle) {
        const typeParsed = roadmapNodeTypeSchema.safeParse(nodeTypeRaw);
        if (!typeParsed.success) {
          errors.push({
            row: rawRow.rowNumber,
            column: 'nodeType',
            message: `Invalid nodeType "${nodeTypeRaw}"`,
          });
        } else {
          nodeType = typeParsed.data;
        }

        const nStatusParsed = roadmapNodeStatusSchema.safeParse(nodeStatusRaw);
        if (!nStatusParsed.success) {
          errors.push({
            row: rawRow.rowNumber,
            column: 'nodeStatus',
            message: `Invalid nodeStatus "${nodeStatusRaw}"`,
          });
        } else {
          nodeStatus = nStatusParsed.data;
        }

        position = Number(positionRaw);
        if (!Number.isInteger(position) || position < 0 || position > 100_000) {
          errors.push({
            row: rawRow.rowNumber,
            column: 'position',
            message: 'position must be a non-negative integer',
          });
          position = 0;
        }

        if (estRaw) {
          const num = Number(estRaw);
          if (!Number.isInteger(num) || num < 0 || num > 100_800) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'estimatedMinutes',
              message: 'estimatedDurationMinutes must be an integer between 0 and 100800',
            });
          } else {
            estimatedMinutes = num;
          }
        }

        if (parentId) {
          if (nodeId && parentId === nodeId) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'parentId',
              message: 'A roadmap topic cannot be its own parent',
            });
          } else if (!fileNodeIds.has(parentId) && !existingNodeById.has(parentId)) {
            errors.push({
              row: rawRow.rowNumber,
              column: 'parentId',
              message: `Parent node "${parentId}" not found in file or workspace`,
            });
          } else if (nodeId) {
            // Check circular reference within file
            const visited = new Set<string>([nodeId]);
            let cursor: string | undefined = parentId;
            while (cursor) {
              if (visited.has(cursor)) {
                errors.push({
                  row: rawRow.rowNumber,
                  column: 'parentId',
                  message: 'Circular parentId hierarchy detected',
                });
                break;
              }
              visited.add(cursor);
              cursor = fileParentByNodeId.get(cursor);
            }
          }
        }
      }

      if (!roadmapTitle) continue;

      const matchedRmId =
        (roadmapId && existingRoadmapById.has(roadmapId) ? roadmapId : undefined) ??
        existingRoadmapByTitle.get(normalizeTitleKey(roadmapTitle));

      if (!matchedRmId) {
        newRoadmaps.add(normalizeTitleKey(roadmapTitle));
      }

      if (nodeTitle) {
        const rmKey = matchedRmId ?? `new-rm:${normalizeTitleKey(roadmapTitle)}`;
        const nodeKey = buildNodeHierarchyKey(rmKey, parentId ?? null, nodeType, nodeTitle);
        const isExistingNode =
          Boolean(nodeId && existingNodeById.has(nodeId)) || existingNodeKeys.has(nodeKey);

        if (isExistingNode) {
          duplicates.push({
            row: rawRow.rowNumber,
            kind: 'existing_roadmap',
            title: nodeTitle,
            message: `Roadmap topic "${nodeTitle}" already exists in "${roadmapTitle}"`,
          });
        } else {
          newTopics.add(nodeId ?? nodeKey);
        }
      } else if (matchedRmId) {
        duplicates.push({
          row: rawRow.rowNumber,
          kind: 'existing_roadmap',
          title: roadmapTitle,
          message: `Roadmap "${roadmapTitle}" already exists in your workspace`,
        });
      }

      rows.push({
        row: rawRow.rowNumber,
        ...(roadmapId ? { roadmapId } : {}),
        roadmap: roadmapTitle,
        ...(roadmapDescription ? { roadmapDescription } : {}),
        ...(roadmapCategory ? { roadmapCategory } : {}),
        roadmapStatus: (rmStatusParsed.success ? rmStatusParsed.data : 'active') as RoadmapStatus,
        ...(roadmapColor ? { roadmapColor } : {}),
        ...(nodeId ? { nodeId } : {}),
        ...(nodeTitle ? { nodeTitle, nodeType, nodeStatus, position } : {}),
        ...(nodeDescription ? { nodeDescription } : {}),
        ...(parentId ? { parentId } : {}),
        ...(parentTopic ? { parentTopic } : {}),
        ...(estimatedMinutes !== undefined ? { estimatedMinutes } : {}),
        taskTitle: nodeTitle ?? roadmapTitle,
        priority: 'medium',
        status: 'todo',
      });
    }

    const dupRows = new Set(duplicates.map((d) => d.row));
    return {
      valid: errors.length === 0,
      totalRows: parsed.rows.length,
      summary: {
        roadmapsToCreate: newRoadmaps.size,
        topicsToCreate: newTopics.size,
        tasksToCreate: 0,
        duplicateCount: duplicates.length,
      },
      rows: rows.filter((r) => !dupRows.has(r.row) || rows.length > 0),
      errors,
      duplicates,
    };
  },

  async confirmImport(
    userIdRaw: string,
    file: { originalname: string; mimetype: string; buffer: Buffer },
    skipDuplicates = false,
  ): Promise<ImportConfirmResult> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const preview = await this.previewImport(userIdRaw, file);

    if (!preview.valid) {
      throw new AppError(400, 'IMPORT_VALIDATION_FAILED', 'Import file contains validation errors', {
        errors: preview.errors,
      });
    }

    if (!skipDuplicates && preview.duplicates.length > 0) {
      throw new AppError(
        409,
        'IMPORT_DUPLICATES_DETECTED',
        'Duplicate or existing records detected. Resolve duplicates or choose skipDuplicates.',
        { duplicates: preview.duplicates },
      );
    }

    const isRoadmapImport = preview.rows.some((r) => Boolean(r.nodeTitle || r.roadmapStatus));
    if (isRoadmapImport) {
      return this.confirmRoadmapExportImport(userId, preview, skipDuplicates);
    }

    const duplicateRows = new Set(preview.duplicates.map((d) => d.row));
    const createdRoadmapIds: Types.ObjectId[] = [];
    const createdNodeIds: Types.ObjectId[] = [];
    const createdTaskIds: Types.ObjectId[] = [];
    const createdRevisionIds: Types.ObjectId[] = [];

    try {
      return await withOptionalTransaction(async (session) => {
        const [existingRoadmaps, existingNodes] = await Promise.all([
          RoadmapModel.find({ userId }, null, session ? { session } : undefined).exec(),
          RoadmapNodeModel.find({ userId }, null, session ? { session } : undefined).exec(),
        ]);

        const roadmapByKey = new Map<string, Types.ObjectId>();
        for (const rm of existingRoadmaps) {
          roadmapByKey.set(normalizeTitleKey(rm.title), rm._id);
        }

        const nodeByKey = new Map<string, Types.ObjectId>();
        for (const node of existingNodes) {
          const key = buildNodeHierarchyKey(
            node.roadmapId.toString(),
            node.parentId ? node.parentId.toString() : null,
            node.type,
            node.title,
          );
          nodeByKey.set(key, node._id);
        }

        let createdRoadmaps = 0;
        let createdTopics = 0;
        let createdTasks = 0;

        for (const row of preview.rows) {
          if (duplicateRows.has(row.row)) {
            continue;
          }

          let targetNodeId: Types.ObjectId | null = null;

          if (row.roadmap) {
            const rmKey = normalizeTitleKey(row.roadmap);
            let roadmapId = roadmapByKey.get(rmKey);
            if (!roadmapId) {
              const [rmDoc] = await RoadmapModel.create(
                [{ userId, title: row.roadmap, status: 'active' }],
                session ? { session } : undefined,
              );
              roadmapId = rmDoc!._id;
              roadmapByKey.set(rmKey, roadmapId);
              createdRoadmapIds.push(roadmapId);
              createdRoadmaps += 1;
            }

            const rmIdStr = roadmapId.toString();
            let parentNodeId: Types.ObjectId | null = null;

            if (row.section) {
              const secKey = buildNodeHierarchyKey(rmIdStr, null, 'section', row.section);
              let secId = nodeByKey.get(secKey);
              if (!secId) {
                const [secDoc] = await RoadmapNodeModel.create(
                  [
                    {
                      userId,
                      roadmapId,
                      title: row.section,
                      parentId: null,
                      type: 'section',
                      status: 'not_started',
                      position: createdTopics,
                    },
                  ],
                  session ? { session } : undefined,
                );
                secId = secDoc!._id;
                nodeByKey.set(secKey, secId);
                createdNodeIds.push(secId);
                createdTopics += 1;
              }
              parentNodeId = secId;
              targetNodeId = secId;
            }

            if (row.topic) {
              const topKey = buildNodeHierarchyKey(
                rmIdStr,
                parentNodeId ? parentNodeId.toString() : null,
                'topic',
                row.topic,
              );
              let topId = nodeByKey.get(topKey);
              if (!topId) {
                const [topDoc] = await RoadmapNodeModel.create(
                  [
                    {
                      userId,
                      roadmapId,
                      title: row.topic,
                      parentId: parentNodeId,
                      type: 'topic',
                      status: 'not_started',
                      position: createdTopics,
                    },
                  ],
                  session ? { session } : undefined,
                );
                topId = topDoc!._id;
                nodeByKey.set(topKey, topId);
                createdNodeIds.push(topId);
                createdTopics += 1;
              }
              parentNodeId = topId;
              targetNodeId = topId;
            }

            if (row.subtopic) {
              const subKey = buildNodeHierarchyKey(
                rmIdStr,
                parentNodeId ? parentNodeId.toString() : null,
                'subtopic',
                row.subtopic,
              );
              let subId = nodeByKey.get(subKey);
              if (!subId) {
                const [subDoc] = await RoadmapNodeModel.create(
                  [
                    {
                      userId,
                      roadmapId,
                      title: row.subtopic,
                      parentId: parentNodeId,
                      type: 'subtopic',
                      status: 'not_started',
                      position: createdTopics,
                    },
                  ],
                  session ? { session } : undefined,
                );
                subId = subDoc!._id;
                nodeByKey.set(subKey, subId);
                createdNodeIds.push(subId);
                createdTopics += 1;
              }
              targetNodeId = subId;
            }
          }

          const linkedNodeObjectIds =
            row.roadmapNodeIds && row.roadmapNodeIds.length > 0
              ? row.roadmapNodeIds.map((id) => new Types.ObjectId(id))
              : targetNodeId
                ? [targetNodeId]
                : [];

          const completedAt = row.status === 'completed' ? new Date() : null;
          const [taskDoc] = await TaskModel.create(
            [
              {
                userId,
                title: row.taskTitle,
                ...(row.description ? { description: row.description } : {}),
                status: row.status,
                priority: row.priority,
                startDate: row.startDate ? new Date(row.startDate) : null,
                dueDate: row.dueDate ? new Date(row.dueDate) : null,
                completedAt,
                folderIds: (row.folderIds ?? []).map((id) => new Types.ObjectId(id)),
                tagIds: (row.tagIds ?? []).map((id) => new Types.ObjectId(id)),
                roadmapNodeIds: linkedNodeObjectIds,
                ...(row.recurrenceFrequency
                  ? {
                      recurrence: {
                        frequency: row.recurrenceFrequency,
                        interval: row.recurrenceInterval ?? 1,
                      },
                    }
                  : {}),
                estimatedDurationMinutes: row.estimatedMinutes ?? null,
                actualDurationMinutes: row.actualDurationMinutes ?? null,
                position: createdTasks,
              },
            ],
            session ? { session } : undefined,
          );
          createdTaskIds.push(taskDoc!._id);
          createdTasks += 1;

          if (row.status === 'completed') {
            const rev = await revisionService.ensureScheduleForCompletedTask(userId, taskDoc!, session);
            if (rev) {
              createdRevisionIds.push(new Types.ObjectId(rev.id));
            }
          }
        }

        return {
          createdRoadmaps,
          createdTopics,
          createdTasks,
          skippedDuplicates: duplicateRows.size,
        };
      });
    } catch (error) {
      await Promise.all([
        createdRevisionIds.length > 0
          ? RevisionModel.deleteMany({ _id: { $in: createdRevisionIds }, userId }).exec()
          : Promise.resolve(),
        createdTaskIds.length > 0
          ? TaskModel.deleteMany({ _id: { $in: createdTaskIds }, userId }).exec()
          : Promise.resolve(),
        createdNodeIds.length > 0
          ? RoadmapNodeModel.deleteMany({ _id: { $in: createdNodeIds }, userId }).exec()
          : Promise.resolve(),
        createdRoadmapIds.length > 0
          ? RoadmapModel.deleteMany({ _id: { $in: createdRoadmapIds }, userId }).exec()
          : Promise.resolve(),
      ]).catch(() => undefined);
      throw error;
    }
  },

  async confirmRoadmapExportImport(
    userId: Types.ObjectId,
    preview: ImportPreviewResult,
    skipDuplicates: boolean,
  ): Promise<ImportConfirmResult> {
    const duplicateRows = new Set(preview.duplicates.map((d) => d.row));
    const createdRoadmapIds: Types.ObjectId[] = [];
    const createdNodeIds: Types.ObjectId[] = [];

    try {
      return await withOptionalTransaction(async (session) => {
        const [existingRoadmaps, existingNodes] = await Promise.all([
          RoadmapModel.find({ userId }, null, session ? { session } : undefined).exec(),
          RoadmapNodeModel.find({ userId }, null, session ? { session } : undefined).exec(),
        ]);

        const roadmapById = new Map(existingRoadmaps.map((r) => [r._id.toString(), r._id]));
        const roadmapByTitle = new Map(
          existingRoadmaps.map((r) => [normalizeTitleKey(r.title), r._id]),
        );
        const nodeIdMap = new Map<string, Types.ObjectId>(
          existingNodes.map((n) => [n._id.toString(), n._id]),
        );

        let createdRoadmaps = 0;
        let createdTopics = 0;
        let skippedDuplicatesCount = 0;

        // Pass 1: Ensure roadmaps exist and map exported nodeIds (parents before children via iterative passes)
        for (const row of preview.rows) {
          const rmTitle = row.roadmap ?? row.taskTitle;
          let rmObjectId =
            (row.roadmapId ? roadmapById.get(row.roadmapId) : undefined) ??
            roadmapByTitle.get(normalizeTitleKey(rmTitle));

          if (!rmObjectId) {
            const [rmDoc] = await RoadmapModel.create(
              [
                {
                  userId,
                  title: rmTitle,
                  ...(row.roadmapDescription ? { description: row.roadmapDescription } : {}),
                  ...(row.roadmapCategory ? { category: row.roadmapCategory } : {}),
                  ...(row.roadmapColor ? { color: row.roadmapColor } : {}),
                  status: row.roadmapStatus ?? 'active',
                },
              ],
              session ? { session } : undefined,
            );
            rmObjectId = rmDoc!._id;
            roadmapByTitle.set(normalizeTitleKey(rmTitle), rmObjectId);
            if (row.roadmapId) roadmapById.set(row.roadmapId, rmObjectId);
            createdRoadmapIds.push(rmObjectId);
            createdRoadmaps += 1;
          }
        }

        // Pass 2: Topological creation of nodes so parentId always resolves
        const pendingRows = preview.rows.filter((r) => {
          if (!r.nodeTitle) return false;
          if (skipDuplicates && duplicateRows.has(r.row)) {
            skippedDuplicatesCount += 1;
            return false;
          }
          return true;
        });

        let remaining = [...pendingRows];
        while (remaining.length > 0) {
          const nextRemaining: ImportPreviewRow[] = [];
          let progressed = false;

          for (const row of remaining) {
            const rmTitle = row.roadmap ?? row.taskTitle;
            const rmObjectId =
              (row.roadmapId ? roadmapById.get(row.roadmapId) : undefined) ??
              roadmapByTitle.get(normalizeTitleKey(rmTitle))!;

            let resolvedParentId: Types.ObjectId | null = null;
            if (row.parentId) {
              const mapped = nodeIdMap.get(row.parentId);
              if (!mapped) {
                nextRemaining.push(row);
                continue;
              }
              resolvedParentId = mapped;
            }

            const [nodeDoc] = await RoadmapNodeModel.create(
              [
                {
                  userId,
                  roadmapId: rmObjectId,
                  title: row.nodeTitle!,
                  ...(row.nodeDescription ? { description: row.nodeDescription } : {}),
                  parentId: resolvedParentId,
                  type: row.nodeType ?? 'topic',
                  status: row.nodeStatus ?? 'not_started',
                  position: row.position ?? 0,
                  estimatedDurationMinutes: row.estimatedMinutes ?? null,
                },
              ],
              session ? { session } : undefined,
            );
            if (row.nodeId) {
              nodeIdMap.set(row.nodeId, nodeDoc!._id);
            }
            createdNodeIds.push(nodeDoc!._id);
            createdTopics += 1;
            progressed = true;
          }

          if (!progressed) {
            throw new AppError(400, 'CIRCULAR_REFERENCE', 'Unable to resolve roadmap node parent hierarchy');
          }
          remaining = nextRemaining;
        }

        return {
          createdRoadmaps,
          createdTopics,
          createdTasks: 0,
          skippedDuplicates: skippedDuplicatesCount,
        };
      });
    } catch (error) {
      await Promise.all([
        createdNodeIds.length > 0
          ? RoadmapNodeModel.deleteMany({ _id: { $in: createdNodeIds }, userId }).exec()
          : Promise.resolve(),
        createdRoadmapIds.length > 0
          ? RoadmapModel.deleteMany({ _id: { $in: createdRoadmapIds }, userId }).exec()
          : Promise.resolve(),
      ]).catch(() => undefined);
      throw error;
    }
  },

  async exportData(
    userIdRaw: string,
    type: ExportDataType,
    format: ExportFormat,
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const userId = assertValidObjectId(userIdRaw, 'userId');

    let headers: string[] = [];
    let rows: Record<string, unknown>[] = [];
    let sheetName = 'Export';

    if (type === 'tasks') {
      sheetName = 'Tasks';
      headers = [
        'id',
        'title',
        'description',
        'status',
        'priority',
        'startDate',
        'dueDate',
        'completedAt',
        'estimatedDurationMinutes',
        'actualDurationMinutes',
        'recurrenceFrequency',
        'recurrenceInterval',
        'folderIds',
        'folders',
        'tagIds',
        'tags',
        'roadmapNodeIds',
        'roadmapTopics',
        'createdAt',
      ];
      const [tasks, folders, tags, nodes] = await Promise.all([
        TaskModel.find({ userId }).sort({ createdAt: -1 }).lean().exec(),
        FolderModel.find({ userId }).select('name').lean().exec(),
        TagModel.find({ userId }).select('name').lean().exec(),
        RoadmapNodeModel.find({ userId }).select('title').lean().exec(),
      ]);
      const folderMap = new Map(folders.map((f) => [f._id.toString(), f.name]));
      const tagMap = new Map(tags.map((t) => [t._id.toString(), t.name]));
      const nodeMap = new Map(nodes.map((n) => [n._id.toString(), n.title]));

      rows = tasks.map((t) => ({
        id: t._id.toString(),
        title: t.title,
        description: t.description ?? '',
        status: t.status,
        priority: t.priority,
        startDate: t.startDate ? t.startDate.toISOString() : '',
        dueDate: t.dueDate ? t.dueDate.toISOString() : '',
        completedAt: t.completedAt ? t.completedAt.toISOString() : '',
        estimatedDurationMinutes: t.estimatedDurationMinutes ?? '',
        actualDurationMinutes: t.actualDurationMinutes ?? '',
        recurrenceFrequency: t.recurrence?.frequency ?? '',
        recurrenceInterval: t.recurrence?.interval ?? '',
        folderIds: t.folderIds.map((id) => id.toString()).join('; '),
        folders: t.folderIds.map((id) => folderMap.get(id.toString()) ?? id.toString()).join('; '),
        tagIds: t.tagIds.map((id) => id.toString()).join('; '),
        tags: t.tagIds.map((id) => tagMap.get(id.toString()) ?? id.toString()).join('; '),
        roadmapNodeIds: t.roadmapNodeIds.map((id) => id.toString()).join('; '),
        roadmapTopics: t.roadmapNodeIds
          .map((id) => nodeMap.get(id.toString()) ?? id.toString())
          .join('; '),
        createdAt: t.createdAt.toISOString(),
      }));
    } else if (type === 'roadmaps') {
      sheetName = 'Roadmaps & Topics';
      headers = [
        'roadmapId',
        'roadmapTitle',
        'roadmapDescription',
        'roadmapCategory',
        'roadmapStatus',
        'roadmapColor',
        'nodeId',
        'nodeTitle',
        'nodeDescription',
        'nodeType',
        'nodeStatus',
        'parentId',
        'parentTopic',
        'position',
        'estimatedDurationMinutes',
      ];
      const [roadmaps, nodes] = await Promise.all([
        RoadmapModel.find({ userId }).sort({ createdAt: -1 }).lean().exec(),
        RoadmapNodeModel.find({ userId }).sort({ position: 1, createdAt: 1 }).lean().exec(),
      ]);
      const nodeTitleMap = new Map(nodes.map((n) => [n._id.toString(), n.title]));

      for (const rm of roadmaps) {
        const rmNodes = nodes.filter((n) => n.roadmapId.equals(rm._id));
        if (rmNodes.length === 0) {
          rows.push({
            roadmapId: rm._id.toString(),
            roadmapTitle: rm.title,
            roadmapDescription: rm.description ?? '',
            roadmapCategory: rm.category ?? '',
            roadmapStatus: rm.status,
            roadmapColor: rm.color ?? '',
            nodeId: '',
            nodeTitle: '',
            nodeDescription: '',
            nodeType: '',
            nodeStatus: '',
            parentId: '',
            parentTopic: '',
            position: '',
            estimatedDurationMinutes: '',
          });
        } else {
          // Export in DFS parent-child order preserving position within each parent
          const childrenByParent = new Map<string, typeof rmNodes>();
          for (const node of rmNodes) {
            const pKey = node.parentId ? node.parentId.toString() : 'root';
            childrenByParent.set(pKey, [...(childrenByParent.get(pKey) ?? []), node]);
          }
          const ordered: typeof rmNodes = [];
          const visit = (parentKey: string) => {
            const children = childrenByParent.get(parentKey) ?? [];
            children.sort((a, b) => a.position - b.position);
            for (const child of children) {
              ordered.push(child);
              visit(child._id.toString());
            }
          };
          visit('root');

          for (const node of ordered) {
            rows.push({
              roadmapId: rm._id.toString(),
              roadmapTitle: rm.title,
              roadmapDescription: rm.description ?? '',
              roadmapCategory: rm.category ?? '',
              roadmapStatus: rm.status,
              roadmapColor: rm.color ?? '',
              nodeId: node._id.toString(),
              nodeTitle: node.title,
              nodeDescription: node.description ?? '',
              nodeType: node.type,
              nodeStatus: node.status,
              parentId: node.parentId ? node.parentId.toString() : '',
              parentTopic: node.parentId ? (nodeTitleMap.get(node.parentId.toString()) ?? '') : '',
              position: node.position,
              estimatedDurationMinutes: node.estimatedDurationMinutes ?? '',
            });
          }
        }
      }
    } else if (type === 'notes') {
      sheetName = 'Notes';
      headers = [
        'id',
        'title',
        'content',
        'linkedTask',
        'linkedTopic',
        'folders',
        'tags',
        'createdAt',
        'updatedAt',
      ];
      const [notes, tasks, nodes, folders, tags] = await Promise.all([
        NoteModel.find({ userId }).sort({ updatedAt: -1 }).lean().exec(),
        TaskModel.find({ userId }).select('title').lean().exec(),
        RoadmapNodeModel.find({ userId }).select('title').lean().exec(),
        FolderModel.find({ userId }).select('name').lean().exec(),
        TagModel.find({ userId }).select('name').lean().exec(),
      ]);
      const taskMap = new Map(tasks.map((t) => [t._id.toString(), t.title]));
      const nodeMap = new Map(nodes.map((n) => [n._id.toString(), n.title]));
      const folderMap = new Map(folders.map((f) => [f._id.toString(), f.name]));
      const tagMap = new Map(tags.map((t) => [t._id.toString(), t.name]));

      rows = notes.map((n) => ({
        id: n._id.toString(),
        title: n.title,
        content: n.content,
        linkedTask: n.taskId ? (taskMap.get(n.taskId.toString()) ?? '') : '',
        linkedTopic: n.roadmapNodeId ? (nodeMap.get(n.roadmapNodeId.toString()) ?? '') : '',
        folders: n.folderIds.map((id) => folderMap.get(id.toString()) ?? '').join('; '),
        tags: n.tagIds.map((id) => tagMap.get(id.toString()) ?? '').join('; '),
        createdAt: n.createdAt.toISOString(),
        updatedAt: n.updatedAt.toISOString(),
      }));
    } else {
      sheetName = 'Revisions';
      headers = [
        'id',
        'sourceType',
        'sourceTitle',
        'revisionNumber',
        'intervalDays',
        'scheduledDate',
        'status',
        'completedAt',
        'scheduleFinished',
        'createdAt',
      ];
      const revisions = await RevisionModel.find({ userId })
        .sort({ scheduledDate: 1 })
        .lean()
        .exec();

      rows = revisions.map((r) => ({
        id: r._id.toString(),
        sourceType: r.sourceType,
        sourceTitle: r.sourceTitle,
        revisionNumber: r.revisionNumber,
        intervalDays: r.intervalDays,
        scheduledDate: r.scheduledDate.toISOString(),
        status: r.status,
        completedAt: r.completedAt ? r.completedAt.toISOString() : '',
        scheduleFinished: r.scheduleFinished,
        createdAt: r.createdAt.toISOString(),
      }));
    }

    if (format === 'xlsx') {
      const buffer = await serializeToXlsx(sheetName, headers, rows);
      return {
        buffer,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `${type}-export.xlsx`,
      };
    }

    const buffer = serializeToCsv(headers, rows);
    return {
      buffer,
      contentType: 'text/csv; charset=utf-8',
      filename: `${type}-export.csv`,
    };
  },
};
