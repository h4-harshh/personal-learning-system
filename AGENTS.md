# AGENTS.md — Personal Learning System

This document defines the architecture, coding standards, conventions, and operational rules for all contributors and AI coding agents working in the **Personal Learning System** monorepo.

---

## 1. Project Overview

Personal Learning System (PLS) is a production-oriented personal productivity and learning management platform supporting:

- Daily task management & reminders
- Spaced repetition and revision reminders
- Learning roadmaps, DSA preparation, and YouTube playlist management
- CSV-to-roadmap import and roadmap-to-CSV/Excel export
- Task-specific and topic-specific notes with custom folders and tags
- Calendar and analytics
- Offline Android support with cross-platform synchronization

The system is structured as a single monorepo with a web app, an Android mobile app, a monolithic modular Express backend, and shared TypeScript packages.

---

## 2. Architecture

- **Monorepo**: `pnpm` workspaces + `Turborepo`
- **Architecture Style**: Modular monolith backend (`apps/server`) serving thin, offline-capable clients (`apps/web`, `apps/mobile`) via a versioned REST API (`/api/v1/*`).
- **No Microservices**: All backend domains live inside `apps/server` organized by feature/domain modules. Do not split into separate services.
- **Single Source of Truth**: Shared types, Zod validation schemas, API client logic, constants, and pure utilities live in `packages/*` and are imported via `@pls/*` workspace packages.

---

## 3. Technology Stack

| Layer | Technologies |
| --- | --- |
| Monorepo | pnpm workspaces, Turborepo, TypeScript |
| Web (`apps/web`) | React, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, Zustand |
| Mobile (`apps/mobile`) | React Native, Expo, TypeScript, Expo Router |
| Backend (`apps/server`) | Node.js, Express.js, TypeScript, MongoDB, Mongoose, Zod |
| Testing | Vitest, Supertest, React Testing Library, Playwright |
| Quality | ESLint, Prettier, strict TypeScript |

---

## 4. Folder Responsibilities

```text
personal-learning-system/
├── apps/
│   ├── web/        # Web UI, routing, client state (Zustand), server cache (TanStack Query)
│   ├── mobile/     # Android-first Expo Router app, offline storage & sync
│   └── server/     # Express app, routes, controllers, services, Mongoose models, middleware
├── packages/
│   ├── shared-types/       # Shared TypeScript interfaces, DTOs, API response envelopes
│   ├── shared-validation/  # Shared Zod schemas for requests, responses, and domain entities
│   ├── api-client/         # Cross-platform fetch-based typed HTTP client
│   ├── shared-utils/       # Pure, platform-agnostic utility functions
│   └── config/             # Shared constants, API route paths, pagination defaults
└── docs/                   # Architecture, database schema, API design, and roadmap docs
```

### Layering Inside `apps/server`

- `src/routes/` — Route definitions and middleware attachment only.
- `src/controllers/` — HTTP request/response translation (parsing validated input, calling services, returning `ApiResponse<T>`).
- `src/services/` — **All business logic** lives here. Services must be independent of Express `Request`/`Response`.
- `src/models/` — Mongoose schemas and data access models.
- `src/middleware/` — Cross-cutting concerns (error handling, validation, auth, rate limiting).
- `src/config/` — Environment validation (`env.ts`) and database setup (`database.ts`).

---

## 5. Coding Conventions

- **Never duplicate business logic** between `apps/web` and `apps/mobile`. Put shared pure logic in `packages/shared-utils` or `packages/shared-validation`, and authoritative business rules in `apps/server/src/services/`.
- **Never duplicate shared TypeScript types**. Define DTOs and API contracts in `packages/shared-types`.
- **Keep functions small and single-purpose** with shallow nesting and early returns.
- **No `any`**: `@typescript-eslint/no-explicit-any` is an error. Use `unknown` with type guards or Zod parsing.
- **Do not overwrite existing working functionality** without an explicit requirement or bug fix.
- **Write modular, maintainable code**; extract shared helpers rather than duplicating blocks.

---

## 6. Naming Conventions

- **Files & directories**: `kebab-case` (e.g., `error-handler.ts`, `shared-validation/`), except React components/screens where `PascalCase.tsx` or Expo Router conventions (`_layout.tsx`, `index.tsx`) apply.
- **Types & Interfaces**: `PascalCase` (e.g., `HealthCheckResponse`, `ApiErrorPayload`).
- **Functions & Variables**: `camelCase`.
- **Constants**: `UPPER_SNAKE_CASE` for primitive/config constants (`API_ROUTES`, `APP_CONFIG`).
- **Workspace Packages**: `@pls/<package-name>`.

---

## 7. TypeScript Rules

- All packages and apps inherit from `tsconfig.base.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`).
- Prefer `type` imports (`import type { ... }`) when importing only types.
- Export public APIs through each package's `src/index.ts`.
- Run `pnpm typecheck` before concluding any task.

---

## 8. Error Handling Standards

- **Backend**:
  - Use `AppError` (`apps/server/src/utils/app-error.ts`) for operational errors with explicit HTTP status codes and machine-readable `code` strings.
  - Route all errors to the centralized `errorHandler` middleware.
  - Never leak stack traces or internal errors in production responses.
- **API Error Envelope**:
  ```json
  {
    "success": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-readable description",
      "details": {}
    }
  }
  ```
- **Clients**: Catch `ApiClientError` from `@pls/api-client` and surface clear user feedback.

---

## 9. API Conventions

- Base prefix: `/api/v1` (defined in `@pls/config`).
- Validate all incoming `body`, `query`, and `params` with Zod schemas from `@pls/shared-validation`.
- Standard success envelope:
  ```json
  {
    "success": true,
    "data": {}
  }
  ```
- Use standard HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`).

---

## 10. Testing Requirements

- **Shared packages**: Unit tests using Vitest (`*.test.ts`).
- **Backend**: Integration and unit tests using Vitest + Supertest (`apps/server/src/**/*.test.ts`).
- **Web**: Component/unit tests with Vitest + React Testing Library; end-to-end tests with Playwright.
- All tests must pass (`pnpm test`) before merging or completing a milestone.

---

## 11. Dependency Management Rules

- Use `pnpm` exclusively. Do not mix `npm` or `yarn` lockfiles.
- Workspace dependencies must use `"workspace:*"`.
- Do not install unnecessary dependencies. Justify any new package against existing stack capabilities.
- Keep shared dependency versions aligned across workspaces (e.g., `typescript`, `zod`, `vitest`, `react`).

---

## 12. Security Requirements

- Validate all environment variables on startup using Zod (`apps/server/src/config/env.ts`).
- Never commit `.env` files or secrets; keep `.env.example` templates updated.
- Use `helmet` and explicit `cors` origin configuration on Express.
- Validate and sanitize all external inputs (API payloads, query params, CSV imports).

---

## 13. Git Workflow

- Keep commits atomic and scoped to a single milestone or feature.
- Run `pnpm build`, `pnpm typecheck`, `pnpm lint`, and `pnpm test` before committing.
- Never commit `dist/`, `node_modules/`, `.env`, or `.turbo/`.

---

## 14. Instructions for Future Development Agents

1. **Read `AGENTS.md` and `docs/` first** before making architectural decisions.
2. **Follow the milestone plan** in `docs/development-roadmap.md` — do not jump ahead or implement unrequested features.
3. **Build shared contracts first**: When adding a feature, define types in `@pls/shared-types` and schemas in `@pls/shared-validation`, then implement backend services/routes, then update `@pls/api-client`, then build web/mobile UI.
4. **Verify end-to-end**: Always run `pnpm build`, `pnpm typecheck`, `pnpm lint`, and `pnpm test` after edits and report exact observed results.
