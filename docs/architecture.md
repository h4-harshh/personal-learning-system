# Architecture Overview

## 1. System Architecture

Personal Learning System uses a **monorepo** managed by `pnpm` workspaces and `Turborepo`.

```text
+-------------------+       +-------------------+
|   Web App (Vite)  |       | Mobile App (Expo) |
|     @pls/web      |       |    @pls/mobile    |
+---------+---------+       +---------+---------+
          |                           |
          +-------------+-------------+
                        |
                        v
             +--------------------+
             |  @pls/api-client   |
             | @pls/shared-types  |
             |@pls/shared-validation|
             +---------+----------+
                       |
                       | HTTPS / JSON (/api/v1/*)
                       v
             +--------------------+
             |   Express Server   |
             |    @pls/server     |
             +---------+----------+
                       |
                       v
             +--------------------+
             |  MongoDB (Mongoose)|
             +--------------------+
```

## 2. Application Responsibilities

- **`apps/web`**: Browser client built with React, Vite, Tailwind CSS, React Router, TanStack Query (server state), and Zustand (local UI state).
- **`apps/mobile`**: Android-first mobile client built with React Native, Expo, and Expo Router. Designed for future offline-first local persistence and background synchronization.
- **`apps/server`**: Modular monolith REST API built with Node.js, Express, TypeScript, Mongoose, and Zod. Owns all business logic, persistence, scheduling/revision calculations, and data export/import.

## 3. Shared Package Responsibilities

| Package | Responsibility |
| --- | --- |
| `@pls/shared-types` | TypeScript interfaces for API envelopes, entities, and pagination. |
| `@pls/shared-validation` | Zod schemas shared across server request validation and client form validation. |
| `@pls/api-client` | Typed `fetch`-based HTTP client used by both web and mobile apps. |
| `@pls/shared-utils` | Pure, platform-agnostic helper functions (dates, parsing, math). |
| `@pls/config` | Shared constants, API route paths, and pagination defaults. |

## 4. Communication Flow

1. Clients (`@pls/web`, `@pls/mobile`) call endpoints via `@pls/api-client`.
2. Requests target `/api/v1/*` on `@pls/server`.
3. `@pls/server` validates inputs with `@pls/shared-validation`, executes business logic in `services/`, persists to MongoDB via `models/`, and returns a standardized `ApiResponse<T>` or `ApiErrorResponse` defined in `@pls/shared-types`.

## 5. Development Setup

1. Install dependencies: `pnpm install`
2. Build shared packages: `pnpm build`
3. Start backend: `pnpm dev:server`
4. Start web app: `pnpm dev:web`
5. Start mobile app: `pnpm dev:mobile`
