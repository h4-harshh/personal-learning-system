# API Design

## Base URL & Versioning

All endpoints are served under `/api/v1` (configured in `@pls/config`).

## Response Envelopes

### Success Response

```json
{
  "success": true,
  "data": {}
}
```

### Error Response

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": {}
  }
}
```

## Implemented Endpoints (Milestone 1 & 2)

### Health

- `GET /api/v1/health` — Returns service status, environment, uptime, and MongoDB connection state.

### Authentication (`/api/v1/auth`)

- `POST /api/v1/auth/register` — Register a new user, hash password, issue JWT access token + refresh session (`HttpOnly` cookie for web; `refreshToken` in JSON body when `x-client-platform: mobile`).
- `POST /api/v1/auth/login` — Authenticate with email/password and issue access + refresh tokens.
- `POST /api/v1/auth/refresh` — Rotate refresh token (revokes previous token; detects token reuse and revokes all user sessions). Protected by CSRF checks for cookie-based requests.
- `POST /api/v1/auth/logout` — Revoke current refresh session and clear refresh cookie.
- `GET /api/v1/auth/me` — Return the authenticated user's profile (`Authorization: Bearer <token>` required).

### User Profile & Preferences (`/api/v1/users`)

All `/api/v1/users/*` endpoints require `Authorization: Bearer <token>`.

- `GET /api/v1/users/me` — Get current user profile.
- `PATCH /api/v1/users/me` — Update permitted profile fields (`name`). Unknown/protected fields are rejected (`400 VALIDATION_ERROR`).
- `GET /api/v1/users/preferences` — Get current user preferences.
- `PATCH /api/v1/users/preferences` — Update permitted preference fields (`timezone`, `theme`, `revisionIntervals`, `dailySummaryEnabled`, `dailySummaryTime`, `notificationsEnabled`). Unknown fields are rejected (`400 VALIDATION_ERROR`).

### Folders (`/api/v1/folders`)

- `GET /api/v1/folders` — List folders (`?tree=true` returns nested `FolderTreeNode[]`).
- `POST /api/v1/folders` — Create a folder (validates `parentId` ownership).
- `GET /api/v1/folders/:id` — Get folder by ID.
- `PATCH /api/v1/folders/:id` — Update folder (prevents self-parenting and circular hierarchies).
- `DELETE /api/v1/folders/:id` — Delete folder safely (reparents children, unlinks from tasks).

### Tags (`/api/v1/tags`)

- `GET /api/v1/tags` — List user tags.
- `POST /api/v1/tags` — Create tag (normalizes name, enforces per-user uniqueness).
- `PATCH /api/v1/tags/:id` — Update tag.
- `DELETE /api/v1/tags/:id` — Delete tag and remove references from tasks.

### Tasks (`/api/v1/tasks`)

- `GET /api/v1/tasks` — List tasks with pagination (`page`, `limit`), filters (`status`, `priority`, `folderId`, `tagId`, `roadmapNodeId`, `dueAfter`, `dueBefore`, `search`), and sorting (`sortBy`, `sortOrder`).
- `POST /api/v1/tasks` — Create task (verifies ownership of `folderIds`, `tagIds`, `roadmapNodeIds`).
- `GET /api/v1/tasks/:id` — Get task by ID.
- `PATCH /api/v1/tasks/:id` — Update task (automatically sets/clears `completedAt` on status transitions).
- `DELETE /api/v1/tasks/:id` — Delete task and clean up task-linked notes.

### Roadmaps & Hierarchical Topics (`/api/v1/roadmaps`, `/api/v1/roadmap-nodes`)

- `GET /api/v1/roadmaps` — List user roadmaps.
- `POST /api/v1/roadmaps` — Create roadmap.
- `GET /api/v1/roadmaps/:id` — Get roadmap by ID.
- `PATCH /api/v1/roadmaps/:id` — Update roadmap.
- `DELETE /api/v1/roadmaps/:id` — Delete roadmap, its nodes, and unlink from tasks/notes.
- `GET /api/v1/roadmaps/:roadmapId/nodes` — Retrieve ordered hierarchical topic tree.
- `POST /api/v1/roadmaps/:roadmapId/nodes` — Create topic node under roadmap (validates `parentId` belongs to same roadmap).
- `PATCH /api/v1/roadmap-nodes/:id` — Update node fields.
- `PATCH /api/v1/roadmap-nodes/:id/move` — Move/reorder node (`parentId`, `position`) with circular-reference prevention.
- `DELETE /api/v1/roadmap-nodes/:id` — Delete node and descendants, unlink from tasks, clean up notes.

### Task-Roadmap Linking

- `POST /api/v1/tasks/:taskId/roadmap-nodes/:nodeId` — Link existing task to existing roadmap topic (idempotent).
- `DELETE /api/v1/tasks/:taskId/roadmap-nodes/:nodeId` — Unlink task from roadmap topic.
- `GET /api/v1/tasks/:taskId/roadmap-nodes` — List roadmap topics linked to a task.
- `GET /api/v1/roadmap-nodes/:nodeId/tasks` — List tasks linked to a roadmap topic.

### Notes (`/api/v1/notes`)

- `GET /api/v1/notes` — List notes with pagination and filters (`taskId`, `roadmapNodeId`, `search`).
- `POST /api/v1/notes` — Create Markdown note (must link to `taskId`, `roadmapNodeId`, or both).
- `GET /api/v1/notes/:id` — Get note by ID.
- `PATCH /api/v1/notes/:id` — Partial update supporting autosave without overwriting omitted fields.
- `DELETE /api/v1/notes/:id` — Delete note.

## Planned Endpoint Groups

- `/api/v1/tasks` — Daily tasks and reminders
- `/api/v1/revisions` — Spaced repetition queue and review logs
- `/api/v1/roadmaps` — Roadmaps, CSV import, CSV/Excel export, DSA & YouTube playlists
- `/api/v1/notes` — Task/topic notes, folders, and tags
- `/api/v1/analytics` — Calendar and progress metrics
- `/api/v1/sync` — Delta sync for offline Android support
