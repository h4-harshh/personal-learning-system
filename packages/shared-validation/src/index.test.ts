import { describe, expect, it } from 'vitest';
import {
  paginationQuerySchema,
  registerSchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from './index.js';

describe('shared-validation', () => {
  it('applies pagination defaults', () => {
    const parsed = paginationQuerySchema.parse({});
    expect(parsed).toEqual({ page: 1, limit: 20 });
  });

  it('rejects limits above maxLimit', () => {
    const result = paginationQuerySchema.safeParse({ page: 1, limit: 500 });
    expect(result.success).toBe(false);
  });

  it('normalizes email and validates strong password in registerSchema', () => {
    const parsed = registerSchema.parse({
      name: '  Alice  ',
      email: '  Alice@Example.COM ',
      password: 'Password123',
    });
    expect(parsed.name).toBe('Alice');
    expect(parsed.email).toBe('alice@example.com');
  });

  it('rejects weak passwords in registerSchema', () => {
    const result = registerSchema.safeParse({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'weak',
    });
    expect(result.success).toBe(false);
  });

  it('rejects unknown fields in updateProfileSchema and updatePreferencesSchema', () => {
    expect(updateProfileSchema.safeParse({ name: 'Bob', isActive: false }).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ theme: 'dark', role: 'admin' }).success).toBe(false);
  });
});
