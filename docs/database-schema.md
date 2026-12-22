# Database Schema (Planned)

> **Status**: Milestone 1 initializes the MongoDB connection module (`apps/server/src/config/database.ts`) without business models. Domain collections will be introduced in subsequent milestones.

## Planned Collections

1. **Users & Preferences** — User profile, timezone, daily study targets, and sync metadata.
2. **Tasks & Reminders** — Daily tasks, due dates, priority, recurrence, and reminder schedules.
3. **Spaced Repetition / Revisions** — Revision items, SM-2 / interval metadata, next review timestamps, and review history.
4. **Roadmaps & Topics** — Hierarchical learning roadmaps, milestones, topics, DSA problem trackers, and YouTube playlist links.
5. **Notes, Folders & Tags** — Rich notes linked to tasks or topics, organized by custom folders and tags.
6. **Sync Log / Outbox** — Change tracking for offline-first Android synchronization.

## Indexing & Integrity Guidelines

- All documents will include `createdAt` and `updatedAt` timestamps.
- Soft-delete flags (`deletedAt`) will be used where offline sync requires tombstone propagation.
- Compound indexes will be defined in Mongoose schemas for user-scoped queries and due-date sorting.
