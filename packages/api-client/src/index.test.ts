import { describe, expect, it } from 'vitest';
import { ApiClientError, createApiClient } from './index.js';

describe('api-client', () => {
  it('calls the health endpoint and returns typed data', async () => {
    const mockFetch: typeof fetch = async (input) => {
      expect(String(input)).toBe('http://localhost:4000/api/v1/health');
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            status: 'ok',
            service: '@pls/server',
            environment: 'test',
            timestamp: '2026-01-01T00:00:00.000Z',
            uptimeSeconds: 1,
            database: { status: 'disconnected' },
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      );
    };

    const client = createApiClient({
      baseUrl: 'http://localhost:4000/',
      fetchImpl: mockFetch,
    });

    const result = await client.getHealth();
    expect(result.success).toBe(true);
    expect(result.data.status).toBe('ok');
  });

  it('throws ApiClientError on non-2xx JSON error response', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Route not found' },
        }),
        {
          status: 404,
          headers: { 'content-type': 'application/json' },
        },
      );

    const client = createApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl: mockFetch,
    });

    await expect(client.request('/missing')).rejects.toBeInstanceOf(ApiClientError);
  });
});
