import type { Revision, Task } from '@pls/shared-types';

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const WEEKDAY_SHORT_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function resolveSafeTimeZone(timeZone?: string | null): string {
  const candidate = timeZone?.trim() || 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return 'UTC';
  }
}

function getZonedDateTimeUtcMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes, fallback: number) => {
    const val = parts.find((p) => p.type === type)?.value;
    const num = val !== undefined ? Number(val) : NaN;
    return Number.isFinite(num) ? num : fallback;
  };

  const year = get('year', date.getUTCFullYear());
  const month = get('month', date.getUTCMonth() + 1);
  const day = get('day', date.getUTCDate());
  const hourRaw = get('hour', date.getUTCHours());
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = get('minute', date.getUTCMinutes());
  const second = get('second', date.getUTCSeconds());

  return Date.UTC(year, month - 1, day, hour, minute, second, 0);
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const utcSecondsMs = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
    0,
  );
  return getZonedDateTimeUtcMs(date, timeZone) - utcSecondsMs;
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
  const month =
    parts.find((p) => p.type === 'month')?.value ?? String(date.getUTCMonth() + 1).padStart(2, '0');
  const day =
    parts.find((p) => p.type === 'day')?.value ?? String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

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

export function getZonedDateRangeIso(
  startDateKey: string,
  endDateKey: string,
  timeZone = 'UTC',
): { startIso: string; endIso: string } {
  const { startIso } = getZonedDayRangeIso(startDateKey, timeZone);
  const { endIso } = getZonedDayRangeIso(endDateKey, timeZone);
  return { startIso, endIso };
}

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

export interface CalendarCell {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

/**
 * Generates a 42-cell (6x7) Sunday-first month grid for the month containing `anchorDateKey`.
 */
export function buildMonthGrid(anchorDateKey: string): CalendarCell[] {
  const { year, month } = parseDateKey(anchorDateKey);
  const firstOfMonth = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0));
  const firstWeekday = firstOfMonth.getUTCDay();
  const startKey = shiftDateKey(formatDateKey(year, month, 1), -firstWeekday);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const key = shiftDateKey(startKey, i);
    const parsed = parseDateKey(key);
    cells.push({
      dateKey: key,
      dayNumber: parsed.day,
      inCurrentMonth: parsed.year === year && parsed.month === month,
    });
  }
  return cells;
}

/**
 * Generates the 7 Sunday-to-Saturday dateKeys for the week containing `anchorDateKey`.
 */
export function buildWeekDays(anchorDateKey: string): CalendarCell[] {
  const { year, month, day } = parseDateKey(anchorDateKey);
  const anchor = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const weekday = anchor.getUTCDay();
  const startKey = shiftDateKey(anchorDateKey, -weekday);

  const days: CalendarCell[] = [];
  for (let i = 0; i < 7; i++) {
    const key = shiftDateKey(startKey, i);
    const parsed = parseDateKey(key);
    days.push({
      dateKey: key,
      dayNumber: parsed.day,
      inCurrentMonth: parsed.year === year && parsed.month === month,
    });
  }
  return days;
}

export function groupTasksByDateKey(
  tasks: Task[],
  timeZone = 'UTC',
): Map<string, Task[]> {
  const map = new Map<string, Task[]>();
  const seenIds = new Set<string>();
  for (const task of tasks) {
    if (!task.dueDate || seenIds.has(task.id)) continue;
    seenIds.add(task.id);
    try {
      const key = getCalendarDateKey(task.dueDate, timeZone);
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(task);
      } else {
        map.set(key, [task]);
      }
    } catch {
      // Skip invalid dates
    }
  }
  return map;
}

export function groupRevisionsByDateKey(
  revisions: Revision[],
  timeZone = 'UTC',
): Map<string, Revision[]> {
  const map = new Map<string, Revision[]>();
  const seenIds = new Set<string>();
  for (const rev of revisions) {
    if (!rev.scheduledDate || seenIds.has(rev.id)) continue;
    seenIds.add(rev.id);
    try {
      const key = getCalendarDateKey(rev.scheduledDate, timeZone);
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(rev);
      } else {
        map.set(key, [rev]);
      }
    } catch {
      // Skip invalid dates
    }
  }
  return map;
}

export function getVisibleCalendarRange(
  view: 'month' | 'week' | 'day',
  anchorDateKey: string,
  timeZone = 'UTC',
): { startIso: string; endIso: string } {
  if (view === 'month') {
    const grid = buildMonthGrid(anchorDateKey);
    return getZonedDateRangeIso(grid[0]!.dateKey, grid[grid.length - 1]!.dateKey, timeZone);
  }
  if (view === 'week') {
    const week = buildWeekDays(anchorDateKey);
    return getZonedDateRangeIso(week[0]!.dateKey, week[6]!.dateKey, timeZone);
  }
  return getZonedDayRangeIso(anchorDateKey, timeZone);
}

export function formatCalendarHeaderTitle(
  view: 'month' | 'week' | 'day',
  anchorDateKey: string,
): string {
  const { year, month, day } = parseDateKey(anchorDateKey);
  if (view === 'month') {
    const d = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0));
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'long',
      year: 'numeric',
    }).format(d);
  }
  if (view === 'week') {
    const week = buildWeekDays(anchorDateKey);
    const first = parseDateKey(week[0]!.dateKey);
    const last = parseDateKey(week[6]!.dateKey);
    const startFmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
    }).format(new Date(Date.UTC(first.year, first.month - 1, first.day, 12, 0, 0)));
    const endFmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(Date.UTC(last.year, last.month - 1, last.day, 12, 0, 0)));
    return `${startFmt} – ${endFmt}`;
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day, 12, 0, 0)));
}
