# Development Roadmap

## Milestone 1: Monorepo & Foundation (Current)
- Initialize pnpm + Turborepo monorepo structure.
- Configure shared packages (`shared-types`, `shared-validation`, `api-client`, `shared-utils`, `config`).
- Initialize `apps/server` (Express, TypeScript, Mongoose connection, Zod env, error handling, `/api/v1/health`).
- Initialize `apps/web` (React, Vite, Tailwind CSS, React Router, TanStack Query, Zustand).
- Initialize `apps/mobile` (Expo, Expo Router, TypeScript, Android config).
- Establish `AGENTS.md` and `docs/`.

## Milestone 2: Core Domain Foundation & Authentication (Recommended Next)
- Define core user/workspace configuration and local/auth strategy.
- Implement base Mongoose models, repository/service patterns, and request validation middleware.
- Build shared navigation shell in `apps/web` and `apps/mobile` wired to `@pls/api-client`.

## Milestone 3: Daily Tasks & Reminders
- Task CRUD, priorities, due dates, and reminder scheduling.
- Web & mobile task views.

## Milestone 4: Learning Roadmaps, DSA & YouTube Playlists
- Roadmap/topic hierarchy, DSA tracking, YouTube playlist integration.
- CSV-to-roadmap importer and roadmap-to-CSV/Excel exporter.

## Milestone 5: Spaced Repetition & Notes
- Revision scheduling engine and review queue.
- Task/topic notes with custom folders and tags.

## Milestone 6: Calendar, Analytics & Offline Sync
- Calendar view and study analytics.
- Offline-first SQLite/local cache on Android with delta synchronization.
