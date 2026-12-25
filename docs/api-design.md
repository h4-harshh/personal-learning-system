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

## Planned Endpoint Groups

- `/api/v1/tasks` — Daily tasks and reminders
- `/api/v1/revisions` — Spaced repetition queue and review logs
- `/api/v1/roadmaps` — Roadmaps, CSV import, CSV/Excel export, DSA & YouTube playlists
- `/api/v1/notes` — Task/topic notes, folders, and tags
- `/api/v1/analytics` — Calendar and progress metrics
- `/api/v1/sync` — Delta sync for offline Android support
