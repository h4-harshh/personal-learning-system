# Database Schema

> **Status**: Milestone 2 implements the `User` and `RefreshSession` collections with Mongoose schemas, validation, and indexes.

## Implemented Collections (Milestone 2)

### 1. `users` (`UserModel`)

Stores user accounts, hashed passwords, and learning/notification preferences.

| Field | Type | Notes |
| --- | --- | --- |
| `name` | `String` | Required, trimmed, 2–100 chars |
| `email` | `String` | Required, trimmed, lowercase, unique |
| `passwordHash` | `String` | Required, `select: false`, bcrypt hash |
| `preferences.timezone` | `String` | Default `'UTC'` |
| `preferences.theme` | `'light' \| 'dark' \| 'system'` | Default `'system'` |
| `preferences.revisionIntervals` | `Number[]` | Default `[1, 3, 7, 15, 30]` |
| `preferences.dailySummaryEnabled` | `Boolean` | Default `false` |
| `preferences.dailySummaryTime` | `String` | `HH:mm`, default `'09:00'` |
| `preferences.notificationsEnabled` | `Boolean` | Default `true` |
| `isActive` | `Boolean` | Default `true` |
| `createdAt` / `updatedAt` | `Date` | Managed by Mongoose `timestamps: true` |

**Indexes**:
- `{ email: 1 }` (unique)
- `{ isActive: 1, createdAt: -1 }`

### 2. `refreshsessions` (`RefreshSessionModel`)

Stores hashed refresh tokens for session rotation, multi-device tracking, and revocation.

| Field | Type | Notes |
| --- | --- | --- |
| `userId` | `ObjectId` | Ref `'User'`, required |
| `tokenHash` | `String` | HMAC-SHA256 hash of opaque token, unique |
| `expiresAt` | `Date` | Required |
| `revokedAt` | `Date \| null` | Default `null` |
| `lastUsedAt` | `Date` | Default `Date.now` |
| `userAgent` | `String` | Optional device/client metadata |
| `createdAt` | `Date` | Managed by Mongoose timestamps |

**Indexes**:
- `{ tokenHash: 1 }` (unique)
- `{ userId: 1, revokedAt: 1 }`
- `{ expiresAt: 1 }` (`expireAfterSeconds: 0` TTL index)

## Planned Collections

- **Tasks & Reminders** — Daily tasks, due dates, priority, recurrence, and reminder schedules.
- **Spaced Repetition / Revisions** — Revision items, interval metadata, next review timestamps, and review history.
- **Roadmaps & Topics** — Hierarchical learning roadmaps, milestones, topics, DSA problem trackers, and YouTube playlist links.
- **Notes, Folders & Tags** — Rich notes linked to tasks or topics, organized by custom folders and tags.
- **Sync Log / Outbox** — Change tracking for offline-first Android synchronization.
