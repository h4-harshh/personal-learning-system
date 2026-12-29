# Personal Learning System

A production-oriented personal productivity and learning management monorepo with a web application, Android mobile application, shared Express/MongoDB backend, and reusable workspace packages.

## Monorepo Structure

```text
personal-learning-system/
├── apps/
│   ├── web/        # React + Vite + TypeScript + Tailwind CSS
│   ├── mobile/     # React Native + Expo + Expo Router
│   └── server/     # Node.js + Express + TypeScript + MongoDB
├── packages/
│   ├── shared-types/       # Common TypeScript types and interfaces
│   ├── shared-validation/  # Shared Zod schemas
│   ├── api-client/         # Typed HTTP client for web & mobile
│   ├── shared-utils/       # Pure cross-platform utility functions
│   └── config/             # Shared constants and environment helpers
├── docs/           # Architecture, database, API, and roadmap docs
└── AGENTS.md       # Engineering standards and instructions for agents
```

## Prerequisites

- **Node.js** `>= 20.0.0`
- **pnpm** `>= 9.0.0`
- **MongoDB** (local instance or MongoDB Atlas URI)
- **Android Studio / Expo Go** (for running the mobile app on Android)

## Quick Start

1. **Install dependencies**

   ```bash
   pnpm install
   ```

2. **Configure environment variables**

   Copy `apps/server/.env.example` to `apps/server/.env` and update values (especially `MONGODB_URI`, `JWT_ACCESS_SECRET`, and `REFRESH_TOKEN_SECRET`).

   Required server environment variables:
   - `PORT` (default `4000`)
   - `NODE_ENV` (`development` | `test` | `production`)
   - `MONGODB_URI` (required in production)
   - `JWT_ACCESS_SECRET` (min 32 chars in production)
   - `JWT_ACCESS_EXPIRES_IN` (e.g. `15m`)
   - `REFRESH_TOKEN_SECRET` (distinct from `JWT_ACCESS_SECRET`, min 32 chars in production)
   - `REFRESH_TOKEN_EXPIRES_IN` (e.g. `30d`)
   - `WEB_ORIGIN` (e.g. `http://localhost:5173`)
   - `APP_VERSION` (e.g. `0.1.0`)

   Copy `apps/web/.env.example` to `apps/web/.env` if you need to override the backend URL:
   - `VITE_API_BASE_URL` (default `http://localhost:4000`)

## Web Application Features

- **Authentication & Preferences**: JWT access tokens in memory, HttpOnly refresh cookie rotation, user profile, theme (`system` / `light` / `dark`), timezone, and configurable spaced-repetition intervals.
- **Tasks, Folders & Tags**: Full task CRUD, priorities, statuses, due dates, recurrence metadata, nested folders, and multi-tag/multi-folder organization.
- **Learning Roadmaps**: Hierarchical sections/topics/subtopics, progress tracking, reordering/moving, and task linking.
- **Notes & Markdown Editor**: Live GFM Markdown preview with syntax highlighting, fullscreen mode, debounced autosave, and task/roadmap linking.
- **Calendar & Revisions**: Month/Week/Day calendar with drag-and-drop task rescheduling, independent task/revision filtering, automatic spaced-repetition scheduling (`[1, 3, 7, 28, 90]` default days), snooze/reschedule, and revision history.
- **CSV / Excel Import & Export**: Template download, preview & duplicate detection, transactional/rollback import, and sanitized CSV/XLSX export.

3. **Build shared packages & run development servers**

   ```bash
   pnpm dev:server   # Starts backend on http://localhost:4000
   pnpm dev:web      # Starts web app on http://localhost:5173
   pnpm dev:mobile   # Starts Expo dev server
   ```

   Or run web + backend together:

   ```bash
   pnpm dev
   ```

## Available Root Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Run web and backend in development mode |
| `pnpm dev:all` | Run all apps (web, mobile, server) in development mode |
| `pnpm dev:web` | Run the web application |
| `pnpm dev:mobile` | Run the Expo mobile application |
| `pnpm dev:server` | Run the Express backend server |
| `pnpm build` | Build all packages and apps |
| `pnpm test` | Run all test suites |
| `pnpm lint` | Run ESLint across the workspace |
| `pnpm typecheck` | Run TypeScript type checking across the workspace |
| `pnpm format` | Format files with Prettier |
| `pnpm format:check` | Check formatting with Prettier |

## Documentation

- [Architecture](docs/architecture.md)
- [Database Schema](docs/database-schema.md)
- [API Design](docs/api-design.md)
- [Deployment Guide (Render, Vercel & MongoDB Atlas)](docs/deployment.md)
- [Development Roadmap](docs/development-roadmap.md)
- [Agent Guidelines](AGENTS.md)
