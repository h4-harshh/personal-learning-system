export type EntityId = string;

export type ISODateString = string;

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface HealthCheckData {
  status: 'ok';
  service: string;
  environment: string;
  timestamp: ISODateString;
  uptimeSeconds: number;
  database: {
    status: 'connected' | 'disconnected' | 'connecting' | 'disconnecting';
  };
}

export type HealthCheckResponse = ApiResponse<HealthCheckData>;

export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserPreferences {
  timezone: string;
  theme: ThemePreference;
  revisionIntervals: number[];
  dailySummaryEnabled: boolean;
  dailySummaryTime: string;
  notificationsEnabled: boolean;
}

export interface User {
  id: EntityId;
  name: string;
  email: string;
  preferences: UserPreferences;
  isActive: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  timezone?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RefreshRequest {
  refreshToken?: string;
}

export interface AuthSessionData {
  user: User;
  accessToken: string;
  expiresIn: string;
  refreshToken?: string;
}

export interface RefreshSessionData {
  accessToken: string;
  expiresIn: string;
  refreshToken?: string;
}

export interface LogoutData {
  loggedOut: boolean;
}

export interface UpdateProfileRequest {
  name?: string;
}

export type UpdatePreferencesRequest = Partial<UserPreferences>;

export type AuthResponse = ApiResponse<AuthSessionData>;
export type RefreshResponse = ApiResponse<RefreshSessionData>;
export type LogoutResponse = ApiResponse<LogoutData>;
export type UserProfileResponse = ApiResponse<User>;
export type UserPreferencesResponse = ApiResponse<UserPreferences>;

// --- Milestone 3: Core Productivity Domain ---

export interface Folder {
  id: EntityId;
  userId: EntityId;
  name: string;
  description?: string;
  parentId: EntityId | null;
  color?: string;
  icon?: string;
  position: number;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface FolderTreeNode extends Folder {
  children: FolderTreeNode[];
}

export interface CreateFolderRequest {
  name: string;
  description?: string;
  parentId?: EntityId | null;
  color?: string;
  icon?: string;
  position?: number;
}

export interface UpdateFolderRequest {
  name?: string;
  description?: string | null;
  parentId?: EntityId | null;
  color?: string | null;
  icon?: string | null;
  position?: number;
}

export interface Tag {
  id: EntityId;
  userId: EntityId;
  name: string;
  color?: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface CreateTagRequest {
  name: string;
  color?: string;
}

export interface UpdateTagRequest {
  name?: string;
  color?: string | null;
}

export type TaskStatus = 'todo' | 'in_progress' | 'completed' | 'cancelled';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface TaskRecurrence {
  frequency: RecurrenceFrequency;
  interval: number;
  daysOfWeek?: number[];
  endDate?: ISODateString | null;
}

export interface Task {
  id: EntityId;
  userId: EntityId;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  startDate: ISODateString | null;
  dueDate: ISODateString | null;
  completedAt: ISODateString | null;
  folderIds: EntityId[];
  tagIds: EntityId[];
  roadmapNodeIds: EntityId[];
  recurrence: TaskRecurrence | null;
  estimatedDurationMinutes: number | null;
  actualDurationMinutes: number | null;
  position: number;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface CreateTaskRequest {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  startDate?: ISODateString | null;
  dueDate?: ISODateString | null;
  folderIds?: EntityId[];
  tagIds?: EntityId[];
  roadmapNodeIds?: EntityId[];
  recurrence?: TaskRecurrence | null;
  estimatedDurationMinutes?: number | null;
  actualDurationMinutes?: number | null;
  position?: number;
}

export interface UpdateTaskRequest {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  startDate?: ISODateString | null;
  dueDate?: ISODateString | null;
  folderIds?: EntityId[];
  tagIds?: EntityId[];
  roadmapNodeIds?: EntityId[];
  recurrence?: TaskRecurrence | null;
  estimatedDurationMinutes?: number | null;
  actualDurationMinutes?: number | null;
  position?: number;
}

export interface ListTasksQuery {
  page?: number;
  limit?: number;
  status?: TaskStatus;
  priority?: TaskPriority;
  folderId?: EntityId;
  tagId?: EntityId;
  roadmapNodeId?: EntityId;
  dueAfter?: ISODateString;
  dueBefore?: ISODateString;
  search?: string;
  sortBy?: 'createdAt' | 'updatedAt' | 'dueDate' | 'priority' | 'position' | 'title';
  sortOrder?: 'asc' | 'desc';
}

export type RoadmapStatus = 'active' | 'completed' | 'archived';

export interface Roadmap {
  id: EntityId;
  userId: EntityId;
  title: string;
  description?: string;
  category?: string;
  color?: string;
  status: RoadmapStatus;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface CreateRoadmapRequest {
  title: string;
  description?: string;
  category?: string;
  color?: string;
  status?: RoadmapStatus;
}

export interface UpdateRoadmapRequest {
  title?: string;
  description?: string | null;
  category?: string | null;
  color?: string | null;
  status?: RoadmapStatus;
}

export type RoadmapNodeType = 'section' | 'topic' | 'subtopic';
export type RoadmapNodeStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';

export interface RoadmapNode {
  id: EntityId;
  userId: EntityId;
  roadmapId: EntityId;
  title: string;
  description?: string;
  parentId: EntityId | null;
  type: RoadmapNodeType;
  status: RoadmapNodeStatus;
  position: number;
  estimatedDurationMinutes: number | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface RoadmapNodeTree extends RoadmapNode {
  children: RoadmapNodeTree[];
}

export interface CreateRoadmapNodeRequest {
  title: string;
  description?: string;
  parentId?: EntityId | null;
  type?: RoadmapNodeType;
  status?: RoadmapNodeStatus;
  position?: number;
  estimatedDurationMinutes?: number | null;
}

export interface UpdateRoadmapNodeRequest {
  title?: string;
  description?: string | null;
  type?: RoadmapNodeType;
  status?: RoadmapNodeStatus;
  position?: number;
  estimatedDurationMinutes?: number | null;
}

export interface MoveRoadmapNodeRequest {
  parentId?: EntityId | null;
  position: number;
}

export interface Note {
  id: EntityId;
  userId: EntityId;
  title: string;
  content: string;
  taskId: EntityId | null;
  roadmapNodeId: EntityId | null;
  folderIds: EntityId[];
  tagIds: EntityId[];
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface CreateNoteRequest {
  title: string;
  content?: string;
  taskId?: EntityId | null;
  roadmapNodeId?: EntityId | null;
  folderIds?: EntityId[];
  tagIds?: EntityId[];
}

export interface UpdateNoteRequest {
  title?: string;
  content?: string;
  taskId?: EntityId | null;
  roadmapNodeId?: EntityId | null;
  folderIds?: EntityId[];
  tagIds?: EntityId[];
}

export interface ListNotesQuery {
  page?: number;
  limit?: number;
  taskId?: EntityId;
  roadmapNodeId?: EntityId;
  folderId?: EntityId;
  tagId?: EntityId;
  search?: string;
}

export interface DeletedResourceData {
  deleted: boolean;
  id: EntityId;
}

export type RevisionSourceType = 'task' | 'roadmap_node';
export type RevisionStatus = 'pending' | 'completed' | 'cancelled';

export interface Revision {
  id: EntityId;
  userId: EntityId;
  sourceType: RevisionSourceType;
  taskId: EntityId | null;
  roadmapNodeId: EntityId | null;
  sourceTitle: string;
  revisionNumber: number;
  intervalDays: number;
  scheduledDate: ISODateString;
  status: RevisionStatus;
  completedAt: ISODateString | null;
  scheduleFinished: boolean;
  intervalsSnapshot?: number[];
  taskPriority?: TaskPriority | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface RescheduleRevisionRequest {
  scheduledDate?: ISODateString;
  snoozeDays?: number;
}

export interface CreateRevisionScheduleRequest {
  taskId?: EntityId | null;
  roadmapNodeId?: EntityId | null;
  startDate?: ISODateString;
}

export interface ListRevisionsQuery {
  page?: number;
  limit?: number;
  status?: RevisionStatus;
  sourceType?: RevisionSourceType;
  taskId?: EntityId;
  roadmapNodeId?: EntityId;
  dueAfter?: ISODateString;
  dueBefore?: ISODateString;
  search?: string;
  sortBy?: 'scheduledDate' | 'createdAt' | 'completedAt' | 'revisionNumber';
  sortOrder?: 'asc' | 'desc';
}

export interface CompleteRevisionResult {
  completedRevision: Revision;
  nextRevision: Revision | null;
  scheduleFinished: boolean;
}

export type ExportDataType = 'tasks' | 'roadmaps' | 'notes' | 'revisions';
export type ExportFormat = 'csv' | 'xlsx';

export interface ImportValidationError {
  row: number;
  column: string;
  message: string;
}

export interface ImportDuplicateInfo {
  row: number;
  kind: 'in_file_task' | 'existing_task' | 'existing_roadmap';
  title: string;
  message: string;
}

export interface ImportPreviewRow {
  row: number;
  roadmapId?: string;
  roadmap?: string;
  roadmapDescription?: string;
  roadmapCategory?: string;
  roadmapStatus?: RoadmapStatus;
  roadmapColor?: string;
  section?: string;
  topic?: string;
  subtopic?: string;
  nodeId?: string;
  nodeTitle?: string;
  nodeDescription?: string;
  nodeType?: RoadmapNodeType;
  nodeStatus?: RoadmapNodeStatus;
  parentId?: string;
  parentTopic?: string;
  position?: number;
  taskTitle: string;
  description?: string;
  priority: TaskPriority;
  status: TaskStatus;
  startDate?: string;
  dueDate?: string;
  estimatedMinutes?: number;
  actualDurationMinutes?: number;
  recurrenceFrequency?: RecurrenceFrequency;
  recurrenceInterval?: number;
  folderIds?: string[];
  tagIds?: string[];
  roadmapNodeIds?: string[];
}

export interface ImportPreviewResult {
  valid: boolean;
  totalRows: number;
  summary: {
    roadmapsToCreate: number;
    topicsToCreate: number;
    tasksToCreate: number;
    duplicateCount: number;
  };
  rows: ImportPreviewRow[];
  errors: ImportValidationError[];
  duplicates: ImportDuplicateInfo[];
}

export interface ImportConfirmResult {
  createdRoadmaps: number;
  createdTopics: number;
  createdTasks: number;
  skippedDuplicates: number;
}

export type FolderResponse = ApiResponse<Folder>;
export type FoldersResponse = ApiResponse<Folder[]>;
export type FolderTreeResponse = ApiResponse<FolderTreeNode[]>;
export type TagResponse = ApiResponse<Tag>;
export type TagsResponse = ApiResponse<Tag[]>;
export type TaskResponse = ApiResponse<Task>;
export type TasksResponse = ApiResponse<PaginatedResponse<Task>>;
export type RoadmapResponse = ApiResponse<Roadmap>;
export type RoadmapsResponse = ApiResponse<Roadmap[]>;
export type RoadmapNodeResponse = ApiResponse<RoadmapNode>;
export type RoadmapNodesTreeResponse = ApiResponse<RoadmapNodeTree[]>;
export type RoadmapNodesListResponse = ApiResponse<RoadmapNode[]>;
export type TaskListResponse = ApiResponse<Task[]>;
export type NoteResponse = ApiResponse<Note>;
export type NotesResponse = ApiResponse<PaginatedResponse<Note>>;
export type RevisionResponse = ApiResponse<Revision>;
export type RevisionsResponse = ApiResponse<PaginatedResponse<Revision>>;
export type CompleteRevisionResponse = ApiResponse<CompleteRevisionResult>;
export type ImportPreviewResponse = ApiResponse<ImportPreviewResult>;
export type ImportConfirmResponse = ApiResponse<ImportConfirmResult>;
export type DeleteResponse = ApiResponse<DeletedResourceData>;
