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
3. `@pls/server` validates inputs with `@pls/shared-validation`, authenticates protected routes via JWT Bearer tokens (`authenticate` middleware), executes business logic in `services/` (enforcing user ownership and cross-entity relationship invariants), persists to MongoDB via `repositories/` and `models/`, and returns a standardized `ApiResponse<T>` or `ApiErrorResponse` defined in `@pls/shared-types`.

### Core Productivity Entity Relationships

- **Tasks** are independent entities that can be linked to multiple **Folders**, **Tags**, and **RoadmapNodes**.
- **RoadmapNodes** are independent hierarchical entities (`section` → `topic` → `subtopic`) stored as flat documents with `parentId` references and assembled into trees on read. Linking a task to a roadmap node never creates a duplicate task.
- **Notes** are independent Markdown entities that must be linked to at least a **Task**, a **RoadmapNode**, or both.

## 5. Authentication & Token Lifecycle

- **Access Tokens**: Short-lived JWTs (`JWT_ACCESS_EXPIRES_IN`, default `15m`) signed with `JWT_ACCESS_SECRET` containing `sub` (user ID) and `email`. Clients keep access tokens in memory and send them in `Authorization: Bearer <token>`.
- **Refresh Tokens**: Cryptographically random opaque tokens (`crypto.randomBytes(48)`), stored in MongoDB (`RefreshSession`) only as HMAC-SHA256 hashes (`REFRESH_TOKEN_SECRET`).
- **Rotation & Reuse Detection**: Every `POST /api/v1/auth/refresh` revokes the previous `RefreshSession` and issues a new refresh token. Presenting an already-revoked refresh token triggers reuse detection and revokes all active sessions for that user.
- **Cross-Platform Delivery**:
  - **Web**: Refresh tokens are stored in `HttpOnly`, `SameSite=Lax` (`Secure` in production) cookies scoped to `/api/v1/auth` and protected against CSRF via `Origin` / `X-Requested-With` verification.
  - **Mobile (Android)**: Clients sending `x-client-platform: mobile` receive the refresh token in the JSON response body for storage in Expo `SecureStore` and pass it in the JSON body on `/refresh` and `/logout`.

## 6. Development Setup

1. Install dependencies: `pnpm install`
2. Configure environment variables: copy `apps/server/.env.example` to `apps/server/.env` and set secrets.
3. Build shared packages: `pnpm build`
4. Start backend: `pnpm dev:server`
5. Start web app: `pnpm dev:web`
6. Start mobile app: `pnpm dev:mobile`
