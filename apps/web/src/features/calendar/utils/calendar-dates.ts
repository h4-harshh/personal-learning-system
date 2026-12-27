import type { Task } from '@pls/shared-types';

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Normalizes an IANA timezone string, falling back to UTC if invalid.
 */
export function resolveSafeTimeZone(timeZone?: string | null): string {
  const candidate = timeZone?.trim() || 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return 'UTC';
  }
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const utcStr = date.toLocaleString('en-US', { timeZone: 'UTC' });
  const tzStr = date.toLocaleString('en-US', { timeZone });
  return new Date(tzStr).getTime() - new Date(utcStr).getTime();
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match) {
    throw new RangeError(`Invalid date key: ${dateKey}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

export function formatDateKey(year: number, month: number, day: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * Converts a Date or ISO string into a YYYY-MM-DD calendar key in the given timezone.
 */
export function getCalendarDateKey(dateOrIso: Date | string, timeZone = 'UTC'): string {
  const date = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid date value: ${String(dateOrIso)}`);
  }
  const safeTz = resolveSafeTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? String(date.getUTCFullYear());
  const month = parts.find((p) => p.type === 'month')?.value ?? String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = parts.find((p) => p.type === 'day')?.value ?? String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes the UTC ISO start (00:00:00.000) and end (23:59:59.999) for a YYYY-MM-DD date in the given timezone.
 * Accounts for DST transitions by computing offsets near the start and end of the zoned day.
 */
export function getZonedDayRangeIso(
  dateKey: string,
  timeZone = 'UTC',
): { startIso: string; endIso: string } {
  const safeTz = resolveSafeTimeZone(timeZone);
  const { year, month, day } = parseDateKey(dateKey);

  const approxStart = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  const startOffset = getTimeZoneOffsetMs(approxStart, safeTz);
  const startMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0) - startOffset;

  const approxEnd = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
  const endOffset = getTimeZoneOffsetMs(approxEnd, safeTz);
  const endMs = Date.UTC(year, month - 1, day, 23, 59, 59, 999) - endOffset;

  return {
    startIso: new Date(startMs).toISOString(),
    endIso: new Date(endMs).toISOString(),
  };
}

/**
 * Computes the UTC ISO range covering an inclusive [startDateKey, endDateKey] range in the given timezone.
 */
export function getZonedDateRangeIso(
  startDateKey: string,
  endDateKey: string,
  timeZone = 'UTC',
): { startIso: string; endIso: string } {
  const { startIso } = getZonedDayRangeIso(startDateKey, timeZone);
  const { endIso } = getZonedDayRangeIso(endDateKey, timeZone);
  return { startIso, endIso };
}

/**
 * Builds a dueDate ISO string for a target calendar dateKey in the user's timezone.
 * Preserves the existing dueDate's local time-of-day in that timezone if available, otherwise uses 09:00.
 */
export function buildDueDateIsoForDateKey(
  dateKey: string,
  timeZone = 'UTC',
  existingDueIso?: string | null,
): string {
  const safeTz = resolveSafeTimeZone(timeZone);
  const { year, month, day } = parseDateKey(dateKey);

  let hour = 9;
  let minute = 0;

  if (existingDueIso) {
    const existing = new Date(existingDueIso);
    if (!Number.isNaN(existing.getTime())) {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: safeTz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(existing);
      const parsedHour = Number(parts.find((p) => p.type === 'hour')?.value);
      const parsedMinute = Number(parts.find((p) => p.type === 'minute')?.value);
      if (!Number.isNaN(parsedHour) && !Number.isNaN(parsedMinute)) {
        hour = parsedHour === 24 ? 0 : parsedHour;
        minute = parsedMinute;
      }
    }
  }

  const approxUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));
  const offset = getTimeZoneOffsetMs(approxUtc, safeTz);
  return new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0) - offset).toISOString();
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays, 12, 0, 0));
  return formatDateKey(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
  );
}

export function shiftMonth(
  year: number,
  month: number,
  deltaMonths: number,
): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month - 1 + deltaMonths, 1, 12, 0, 0));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
  };
}

/**
 * Returns YYYY-MM-DD date keys for a full Sunday-Saturday month calendar grid (35 or 42 days).
 */
export function getMonthGridDays(year: number, month: number): string[] {
  const firstDay = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0));
  const startWeekday = firstDay.getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, month, 0, 12, 0, 0)).getUTCDate();
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  const firstKey = formatDateKey(year, month, 1);
  const gridStartKey = shiftDateKey(firstKey, -startWeekday);

  const days: string[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    days.push(shiftDateKey(gridStartKey, i));
  }
  return days;
}

/**
 * Returns the 7 YYYY-MM-DD date keys (Sunday to Saturday) for the week containing anchorDateKey.
 */
export function getWeekDays(anchorDateKey: string): string[] {
  const { year, month, day } = parseDateKey(anchorDateKey);
  const weekday = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
  const sundayKey = shiftDateKey(anchorDateKey, -weekday);
  return Array.from({ length: 7 }, (_, i) => shiftDateKey(sundayKey, i));
}

export function formatMonthTitle(year: number, month: number): string {
  const d = new Date(Date.UTC(year, month - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function formatWeekRangeLabel(weekDays: string[]): string {
  if (weekDays.length === 0) return '';
  const first = parseDateKey(weekDays[0]!);
  const last = parseDateKey(weekDays[weekDays.length - 1]!);
  const firstDate = new Date(Date.UTC(first.year, first.month - 1, first.day, 12, 0, 0));
  const lastDate = new Date(Date.UTC(last.year, last.month - 1, last.day, 12, 0, 0));

  const startStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(firstDate);

  const endStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(lastDate);

  return `${startStr} – ${endStr}`;
}

export function formatDayTitle(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function formatShortDayLabel(dateKey: string): { weekday: string; dayNum: number; monthShort: string } {
  const { year, month, day } = parseDateKey(dateKey);
  const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return {
    weekday: new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(d),
    dayNum: day,
    monthShort: new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' }).format(d),
  };
}

export function formatTaskTimeOnly(iso: string | null, timeZone = 'UTC'): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const safeTz = resolveSafeTimeZone(timeZone);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}

export function isTaskOverdue(task: Task, nowIso: string): boolean {
  if (!task.dueDate) return false;
  if (task.status === 'completed' || task.status === 'cancelled') return false;
  return task.dueDate < nowIso;
}
