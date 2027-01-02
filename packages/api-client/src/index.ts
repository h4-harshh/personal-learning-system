import { API_ROUTES } from '@pls/config';
import type {
  ApiErrorPayload,
  ApiErrorResponse,
  AuthResponse,
  CompleteRevisionResponse,
  CreateFolderRequest,
  CreateNoteRequest,
  CreateRevisionScheduleRequest,
  CreateRoadmapNodeRequest,
  CreateRoadmapRequest,
  CreateTagRequest,
  CreateTaskRequest,
  DeleteResponse,
  ExportDataType,
  ExportFormat,
  FolderResponse,
  FoldersResponse,
  FolderTreeResponse,
  HealthCheckResponse,
  ImportConfirmResponse,
  ImportPreviewResponse,
  ListNotesQuery,
  ListRevisionsQuery,
  ListTasksQuery,
  LoginRequest,
  LogoutResponse,
  MoveRoadmapNodeRequest,
  NoteResponse,
  NotesResponse,
  RefreshRequest,
  RefreshResponse,
  RegisterRequest,
  RescheduleRevisionRequest,
  RevisionResponse,
  RevisionsResponse,
  RoadmapNodeResponse,
  RoadmapNodesListResponse,
  RoadmapNodesTreeResponse,
  RoadmapResponse,
  RoadmapsResponse,
  TagResponse,
  TagsResponse,
  TaskListResponse,
  TaskResponse,
  TasksResponse,
  UpdateFolderRequest,
  UpdateNoteRequest,
  UpdatePreferencesRequest,
  UpdateProfileRequest,
  UpdateRoadmapNodeRequest,
  UpdateRoadmapRequest,
  UpdateTagRequest,
  UpdateTaskRequest,
  UserPreferencesResponse,
  UserProfileResponse,
} from '@pls/shared-types';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = payload.code;
    this.details = payload.details;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  getHeaders?: () => Promise<Record<string, string>> | Record<string, string>;
  fetchImpl?: typeof fetch;
  credentials?: RequestCredentials;
}

export interface RequestOptions extends Omit<RequestInit, 'body' | 'headers'> {
  body?: unknown;
  headers?: Record<string, string>;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

function toQueryString(params?: object): string {
  if (!params) {
    return '';
  }
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const query = searchParams.toString();
  return query ? `?${query}` : '';
}

export function createApiClient(config: ApiClientConfig) {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const fetchFn = config.fetchImpl ?? globalThis.fetch;

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { body, headers: customHeaders, ...restOptions } = options;
    const dynamicHeaders = config.getHeaders ? await config.getHeaders() : {};
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...dynamicHeaders,
      ...customHeaders,
    };

    const init: RequestInit = {
      ...(config.credentials !== undefined ? { credentials: config.credentials } : {}),
      ...restOptions,
      headers,
    };

    if (body !== undefined) {
      if (typeof FormData !== 'undefined' && body instanceof FormData) {
        init.body = body;
      } else {
        headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
        init.body = typeof body === 'string' ? body : JSON.stringify(body);
      }
    }

    const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const response = await fetchFn(url, init);
    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? ((await response.json()) as unknown) : null;

    if (!response.ok) {
      const errorBody = payload as Partial<ApiErrorResponse> | null;
      const errorPayload: ApiErrorPayload = errorBody?.error ?? {
        code: 'HTTP_ERROR',
        message: `Request failed with status ${response.status}`,
      };
      throw new ApiClientError(response.status, errorPayload);
    }

    return payload as T;
  }

  async function downloadFile(path: string): Promise<{ blob: Blob; filename: string | null }> {
    const dynamicHeaders = config.getHeaders ? await config.getHeaders() : {};
    const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const response = await fetchFn(url, {
      method: 'GET',
      ...(config.credentials !== undefined ? { credentials: config.credentials } : {}),
      headers: {
        ...dynamicHeaders,
      },
    });

    if (!response.ok) {
      const contentType = response.headers.get('content-type') ?? '';
      const payload = contentType.includes('application/json')
        ? ((await response.json()) as Partial<ApiErrorResponse> | null)
        : null;
      throw new ApiClientError(
        response.status,
        payload?.error ?? {
          code: 'HTTP_ERROR',
          message: `Download failed with status ${response.status}`,
        },
      );
    }

    const disposition = response.headers.get('content-disposition') ?? '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const blob = await response.blob();
    return { blob, filename: match?.[1] ?? null };
  }

  async function downloadBinaryFile(
    path: string,
  ): Promise<{ bytes: Uint8Array; filename: string | null; contentType: string }> {
    const dynamicHeaders = config.getHeaders ? await config.getHeaders() : {};
    const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const response = await fetchFn(url, {
      method: 'GET',
      ...(config.credentials !== undefined ? { credentials: config.credentials } : {}),
      headers: {
        ...dynamicHeaders,
      },
    });

    if (!response.ok) {
      const contentType = response.headers.get('content-type') ?? '';
      const payload = contentType.includes('application/json')
        ? ((await response.json()) as Partial<ApiErrorResponse> | null)
        : null;
      throw new ApiClientError(
        response.status,
        payload?.error ?? {
          code: 'HTTP_ERROR',
          message: `Download failed with status ${response.status}`,
        },
      );
    }

    const disposition = response.headers.get('content-disposition') ?? '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
    const buffer = await response.arrayBuffer();
    return {
      bytes: new Uint8Array(buffer),
      filename: match?.[1] ?? null,
      contentType,
    };
  }

  return {
    request,
    getHealth: () => request<HealthCheckResponse>(API_ROUTES.health, { method: 'GET' }),
    register: (body: RegisterRequest) =>
      request<AuthResponse>(API_ROUTES.auth.register, { method: 'POST', body }),
    login: (body: LoginRequest) =>
      request<AuthResponse>(API_ROUTES.auth.login, { method: 'POST', body }),
    refresh: (body?: RefreshRequest) =>
      request<RefreshResponse>(API_ROUTES.auth.refresh, {
        method: 'POST',
        ...(body !== undefined ? { body } : {}),
      }),
    logout: (body?: RefreshRequest) =>
      request<LogoutResponse>(API_ROUTES.auth.logout, {
        method: 'POST',
        ...(body !== undefined ? { body } : {}),
      }),
    getMe: () => request<UserProfileResponse>(API_ROUTES.auth.me, { method: 'GET' }),
    getProfile: () => request<UserProfileResponse>(API_ROUTES.users.me, { method: 'GET' }),
    updateProfile: (body: UpdateProfileRequest) =>
      request<UserProfileResponse>(API_ROUTES.users.me, { method: 'PATCH', body }),
    getPreferences: () =>
      request<UserPreferencesResponse>(API_ROUTES.users.preferences, { method: 'GET' }),
    updatePreferences: (body: UpdatePreferencesRequest) =>
      request<UserPreferencesResponse>(API_ROUTES.users.preferences, { method: 'PATCH', body }),

    // Folders
    listFolders: () => request<FoldersResponse>(API_ROUTES.folders, { method: 'GET' }),
    listFolderTree: () =>
      request<FolderTreeResponse>(`${API_ROUTES.folders}?tree=true`, { method: 'GET' }),
    getFolder: (id: string) =>
      request<FolderResponse>(`${API_ROUTES.folders}/${id}`, { method: 'GET' }),
    createFolder: (body: CreateFolderRequest) =>
      request<FolderResponse>(API_ROUTES.folders, { method: 'POST', body }),
    updateFolder: (id: string, body: UpdateFolderRequest) =>
      request<FolderResponse>(`${API_ROUTES.folders}/${id}`, { method: 'PATCH', body }),
    deleteFolder: (id: string) =>
      request<DeleteResponse>(`${API_ROUTES.folders}/${id}`, { method: 'DELETE' }),

    // Tags
    listTags: () => request<TagsResponse>(API_ROUTES.tags, { method: 'GET' }),
    createTag: (body: CreateTagRequest) =>
      request<TagResponse>(API_ROUTES.tags, { method: 'POST', body }),
    updateTag: (id: string, body: UpdateTagRequest) =>
      request<TagResponse>(`${API_ROUTES.tags}/${id}`, { method: 'PATCH', body }),
    deleteTag: (id: string) =>
      request<DeleteResponse>(`${API_ROUTES.tags}/${id}`, { method: 'DELETE' }),

    // Tasks
    listTasks: (query?: ListTasksQuery) =>
      request<TasksResponse>(`${API_ROUTES.tasks}${toQueryString(query)}`, { method: 'GET' }),
    getTask: (id: string) =>
      request<TaskResponse>(`${API_ROUTES.tasks}/${id}`, { method: 'GET' }),
    createTask: (body: CreateTaskRequest) =>
      request<TaskResponse>(API_ROUTES.tasks, { method: 'POST', body }),
    updateTask: (id: string, body: UpdateTaskRequest) =>
      request<TaskResponse>(`${API_ROUTES.tasks}/${id}`, { method: 'PATCH', body }),
    deleteTask: (id: string) =>
      request<DeleteResponse>(`${API_ROUTES.tasks}/${id}`, { method: 'DELETE' }),

    // Roadmaps
    listRoadmaps: () => request<RoadmapsResponse>(API_ROUTES.roadmaps, { method: 'GET' }),
    getRoadmap: (id: string) =>
      request<RoadmapResponse>(`${API_ROUTES.roadmaps}/${id}`, { method: 'GET' }),
    createRoadmap: (body: CreateRoadmapRequest) =>
      request<RoadmapResponse>(API_ROUTES.roadmaps, { method: 'POST', body }),
    updateRoadmap: (id: string, body: UpdateRoadmapRequest) =>
      request<RoadmapResponse>(`${API_ROUTES.roadmaps}/${id}`, { method: 'PATCH', body }),
    deleteRoadmap: (id: string) =>
      request<DeleteResponse>(`${API_ROUTES.roadmaps}/${id}`, { method: 'DELETE' }),

    // Roadmap Nodes
    getRoadmapNodesTree: (roadmapId: string) =>
      request<RoadmapNodesTreeResponse>(`${API_ROUTES.roadmaps}/${roadmapId}/nodes`, {
        method: 'GET',
      }),
    createRoadmapNode: (roadmapId: string, body: CreateRoadmapNodeRequest) =>
      request<RoadmapNodeResponse>(`${API_ROUTES.roadmaps}/${roadmapId}/nodes`, {
        method: 'POST',
        body,
      }),
    updateRoadmapNode: (nodeId: string, body: UpdateRoadmapNodeRequest) =>
      request<RoadmapNodeResponse>(`${API_ROUTES.roadmapNodes}/${nodeId}`, {
        method: 'PATCH',
        body,
      }),
    moveRoadmapNode: (nodeId: string, body: MoveRoadmapNodeRequest) =>
      request<RoadmapNodeResponse>(`${API_ROUTES.roadmapNodes}/${nodeId}/move`, {
        method: 'PATCH',
        body,
      }),
    deleteRoadmapNode: (nodeId: string) =>
      request<DeleteResponse>(`${API_ROUTES.roadmapNodes}/${nodeId}`, { method: 'DELETE' }),

    // Task-Roadmap Linking
    linkTaskToRoadmapNode: (taskId: string, nodeId: string) =>
      request<TaskResponse>(`${API_ROUTES.tasks}/${taskId}/roadmap-nodes/${nodeId}`, {
        method: 'POST',
      }),
    unlinkTaskFromRoadmapNode: (taskId: string, nodeId: string) =>
      request<TaskResponse>(`${API_ROUTES.tasks}/${taskId}/roadmap-nodes/${nodeId}`, {
        method: 'DELETE',
      }),
    listTaskRoadmapNodes: (taskId: string) =>
      request<RoadmapNodesListResponse>(`${API_ROUTES.tasks}/${taskId}/roadmap-nodes`, {
        method: 'GET',
      }),
    listRoadmapNodeTasks: (nodeId: string) =>
      request<TaskListResponse>(`${API_ROUTES.roadmapNodes}/${nodeId}/tasks`, {
        method: 'GET',
      }),

    // Notes
    listNotes: (query?: ListNotesQuery) =>
      request<NotesResponse>(`${API_ROUTES.notes}${toQueryString(query)}`, { method: 'GET' }),
    getNote: (id: string) =>
      request<NoteResponse>(`${API_ROUTES.notes}/${id}`, { method: 'GET' }),
    createNote: (body: CreateNoteRequest) =>
      request<NoteResponse>(API_ROUTES.notes, { method: 'POST', body }),
    updateNote: (id: string, body: UpdateNoteRequest) =>
      request<NoteResponse>(`${API_ROUTES.notes}/${id}`, { method: 'PATCH', body }),
    deleteNote: (id: string) =>
      request<DeleteResponse>(`${API_ROUTES.notes}/${id}`, { method: 'DELETE' }),

    // Revisions
    listRevisions: (query?: ListRevisionsQuery) =>
      request<RevisionsResponse>(`${API_ROUTES.revisions}${toQueryString(query)}`, {
        method: 'GET',
      }),
    createRevisionSchedule: (body: CreateRevisionScheduleRequest) =>
      request<RevisionResponse>(API_ROUTES.revisions, { method: 'POST', body }),
    completeRevision: (id: string) =>
      request<CompleteRevisionResponse>(`${API_ROUTES.revisions}/${id}/complete`, {
        method: 'POST',
      }),
    cancelRevision: (id: string) =>
      request<RevisionResponse>(`${API_ROUTES.revisions}/${id}/cancel`, {
        method: 'POST',
      }),
    rescheduleRevision: (id: string, body: RescheduleRevisionRequest) =>
      request<RevisionResponse>(`${API_ROUTES.revisions}/${id}/reschedule`, {
        method: 'POST',
        body,
      }),

    // Import / Export
    previewImport: (formData: FormData) =>
      request<ImportPreviewResponse>(`${API_ROUTES.importExport}/import/preview`, {
        method: 'POST',
        body: formData,
      }),
    confirmImport: (formData: FormData, skipDuplicates = false) =>
      request<ImportConfirmResponse>(
        `${API_ROUTES.importExport}/import/confirm?skipDuplicates=${String(skipDuplicates)}`,
        {
          method: 'POST',
          body: formData,
        },
      ),
    downloadTemplate: (format: ExportFormat) =>
      downloadFile(`${API_ROUTES.importExport}/template?format=${format}`),
    exportData: (type: ExportDataType, format: ExportFormat) =>
      downloadFile(`${API_ROUTES.importExport}/export?type=${type}&format=${format}`),
    downloadTemplateBytes: (format: ExportFormat) =>
      downloadBinaryFile(`${API_ROUTES.importExport}/template?format=${format}`),
    exportDataBytes: (type: ExportDataType, format: ExportFormat) =>
      downloadBinaryFile(`${API_ROUTES.importExport}/export?type=${type}&format=${format}`),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
