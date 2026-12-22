import { API_ROUTES } from '@pls/config';
import { healthCheckDataSchema } from '@pls/shared-validation';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

describe('server', () => {
  const app = createApp();

  it('GET /api/v1/health returns 200 and valid health payload', async () => {
    const response = await request(app).get(API_ROUTES.health);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(() => healthCheckDataSchema.parse(response.body.data)).not.toThrow();
  });

  it('returns 404 JSON error for unknown routes', async () => {
    const response = await request(app).get('/api/v1/unknown-route');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/v1/unknown-route not found',
      },
    });
  });
});
