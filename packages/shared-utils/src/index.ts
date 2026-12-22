/**
 * Formats a Date or timestamp into an ISO-8601 string.
 */
export function formatIsoDate(date: Date | number | string = new Date()): string {
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) {
    throw new RangeError(`Invalid date value provided: ${String(date)}`);
  }
  return parsed.toISOString();
}

/**
 * Checks whether a value is a non-empty string after trimming whitespace.
 */
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Safely parses JSON without throwing, returning null on invalid input.
 */
export function safeJsonParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Clamps a numeric value between inclusive min and max bounds.
 */
export function clamp(value: number, min: number, max: number): number {
  if (min > max) {
    throw new RangeError(`min (${min}) cannot be greater than max (${max})`);
  }
  return Math.min(Math.max(value, min), max);
}
