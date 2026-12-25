# Database Schema

> **Status**: Milestone 3 implements the core productivity data layer (`Folder`, `Tag`, `Task`, `Roadmap`, `RoadmapNode`, `Note`) alongside Milestone 2's `User` and `RefreshSession` collections.

## Implemented Collections

### 1. `users` (`UserModel`)

Stores user accounts, hashed passwords, and learning/notification preferences.

- **Indexes**: `{ email: 1 }` (unique), `{ isActive: 1, createdAt: -1 }`.

### 2. `refreshsessions` (`RefreshSessionModel`)

Stores hashed refresh tokens for session rotation, multi-device tracking, and revocation.

- **Indexes**: `{ tokenHash: 1 }` (unique), `{ userId: 1, revokedAt: 1 }`, `{ expiresAt: 1 }` (`expireAfterSeconds: 0` TTL index).

### 3. `folders` (`FolderModel`)

Hierarchical user-owned folders (`parentId` references `Folder` or `null`).

- **Indexes**: `{ userId: 1, parentId: 1, position: 1, name: 1 }` — supports fast user-scoped hierarchy listing and sibling ordering.
- **Deletion Policy**: Deleting a folder promotes its direct child folders to the deleted folder's `parentId` and removes the folder ID from all tasks' `folderIds` arrays. **Tasks are never deleted when a folder is deleted.**

### 4. `tags` (`TagModel`)

Normalized user-owned tags (`normalizedName = name.trim().toLowerCase()`).

- **Indexes**: `{ userId: 1, normalizedName: 1 }` (unique) — prevents duplicate tag names per user while allowing different users to share the same tag name.
- **Deletion Policy**: Deleting a tag removes its ID from all tasks' `tagIds` arrays.

### 5. `tasks` (`TaskModel`)

Independent task entities with `status` (`todo`, `in_progress`, `completed`, `cancelled`), `priority` (`low`, `medium`, `high`, `urgent`), `startDate`, `dueDate`, `completedAt`, `folderIds`, `tagIds`, `roadmapNodeIds`, `recurrence` configuration, durations, and `position`.

- **Indexes**:
  - `{ userId: 1, status: 1, dueDate: 1 }` — user task list filtered by status and sorted/filtered by due date.
  - `{ userId: 1, priority: 1 }` — priority filtering.
  - `{ userId: 1, folderIds: 1 }` — folder-scoped task queries.
  - `{ userId: 1, tagIds: 1 }` — tag-scoped task queries.
  - `{ userId: 1, roadmapNodeIds: 1 }` — roadmap-topic-linked task queries.
- **Deletion Policy**: Deleting a task deletes notes linked *only* to that task (`roadmapNodeId === null`) and unsets `taskId = null` on notes that are also linked to a roadmap topic.

### 6. `roadmaps` (`RoadmapModel`)

Top-level learning roadmaps (`status`: `active`, `completed`, `archived`).

- **Indexes**: `{ userId: 1, status: 1, updatedAt: -1 }` — user roadmap listing filtered by status.
- **Deletion Policy**: Deleting a roadmap deletes all of its `RoadmapNode` documents, removes those node IDs from tasks' `roadmapNodeIds`, and cleans up notes linked to those nodes (preserving dual-linked task notes).

### 7. `roadmapnodes` (`RoadmapNodeModel`)

Independent hierarchical roadmap topics (`section`, `topic`, `subtopic`) stored as flat documents with `roadmapId` and `parentId` references (never embedded as monolithic trees).

- **Indexes**: `{ userId: 1, roadmapId: 1, parentId: 1, position: 1 }` — ordered tree assembly and sibling queries.
- **Deletion Policy**: Deleting a node recursively deletes its descendant nodes, removes all deleted node IDs from tasks' `roadmapNodeIds` (without deleting tasks), and cleans up notes linked to those nodes.

### 8. `notes` (`NoteModel`)

Independent Markdown notes linked to at least one `taskId` or `roadmapNodeId` (or both).

- **Indexes**:
  - `{ userId: 1, taskId: 1 }` — notes for a task.
  - `{ userId: 1, roadmapNodeId: 1 }` — notes for a roadmap topic.
