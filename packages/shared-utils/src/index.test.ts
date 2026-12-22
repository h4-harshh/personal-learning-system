import { describe, expect, it } from 'vitest';
import { clamp, formatIsoDate, isNonEmptyString, safeJsonParse } from './index.js';

describe('shared-utils', () => {
  it('formats valid dates as ISO strings', () => {
    expect(formatIsoDate('2026-01-01T00:00:00.000Z')).toBe('2026-01-01T00:00:00.000Z');
  });

  it('throws on invalid dates', () => {
    expect(() => formatIsoDate('not-a-date')).toThrow(RangeError);
  });

  it('validates non-empty strings', () => {
    expect(isNonEmptyString('hello')).toBe(true);
    expect(isNonEmptyString('   ')).toBe(false);
    expect(isNonEmptyString(123)).toBe(false);
  });

  it('parses JSON safely', () => {
    expect(safeJsonParse<{ ok: boolean }>('{"ok":true}')).toEqual({ ok: true });
    expect(safeJsonParse('{invalid')).toBeNull();
  });

  it('clamps numbers within bounds', () => {
    expect(clamp(5, 1, 10)).toBe(5);
    expect(clamp(-3, 1, 10)).toBe(1);
    expect(clamp(42, 1, 10)).toBe(10);
  });
});
