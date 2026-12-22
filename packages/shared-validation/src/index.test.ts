import { describe, expect, it } from 'vitest';
import { paginationQuerySchema } from './index.js';

describe('shared-validation', () => {
  it('applies pagination defaults', () => {
    const parsed = paginationQuerySchema.parse({});
    expect(parsed).toEqual({ page: 1, limit: 20 });
  });

  it('rejects limits above maxLimit', () => {
    const result = paginationQuerySchema.safeParse({ page: 1, limit: 500 });
    expect(result.success).toBe(false);
  });
});
