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

## Implemented Endpoints (Milestone 1)

### `GET /api/v1/health`

Returns service status, environment, uptime, and MongoDB connection state.

**Example Response (`200 OK`)**:

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "@pls/server",
    "environment": "development",
    "timestamp": "2026-12-22T17:00:00.000Z",
    "uptimeSeconds": 12,
    "database": {
      "status": "disconnected"
    }
  }
}
```

## Planned Endpoint Groups

- `/api/v1/tasks` — Daily tasks and reminders
- `/api/v1/revisions` — Spaced repetition queue and review logs
- `/api/v1/roadmaps` — Roadmaps, CSV import, CSV/Excel export, DSA & YouTube playlists
- `/api/v1/notes` — Task/topic notes, folders, and tags
- `/api/v1/analytics` — Calendar and progress metrics
- `/api/v1/sync` — Delta sync for offline Android support
