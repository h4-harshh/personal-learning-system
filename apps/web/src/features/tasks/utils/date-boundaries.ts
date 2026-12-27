export interface DayBoundaries {
  dateLabel: string;
  startOfTodayIso: string;
  endOfTodayIso: string;
  startOfTomorrowIso: string;
  endOfUpcomingIso: string;
  nowIso: string;
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const utcStr = date.toLocaleString('en-US', { timeZone: 'UTC' });
  const tzStr = date.toLocaleString('en-US', { timeZone });
  return new Date(tzStr).getTime() - new Date(utcStr).getTime();
}

function getCalendarPartsInTimeZone(
  date: Date,
  timeZone: string,
): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getUTCMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? date.getUTCDate());
  return { year, month, day };
}

export function getDayBoundaries(timeZone = 'UTC', now = new Date()): DayBoundaries {
  let safeTimeZone = timeZone;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: safeTimeZone }).format(now);
  } catch {
    safeTimeZone = 'UTC';
  }

  const { year, month, day } = getCalendarPartsInTimeZone(now, safeTimeZone);
  const noonUtc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
  const offsetMs = getTimeZoneOffsetMs(noonUtc, safeTimeZone);

  const startOfTodayMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0) - offsetMs;
  const endOfTodayMs = Date.UTC(year, month - 1, day, 23, 59, 59, 999) - offsetMs;
  const startOfTomorrowMs = endOfTodayMs + 1;
  const endOfUpcomingMs = startOfTodayMs + 7 * 24 * 60 * 60 * 1000 - 1;

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTimeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now);

  return {
    dateLabel,
    startOfTodayIso: new Date(startOfTodayMs).toISOString(),
    endOfTodayIso: new Date(endOfTodayMs).toISOString(),
    startOfTomorrowIso: new Date(startOfTomorrowMs).toISOString(),
    endOfUpcomingIso: new Date(endOfUpcomingMs).toISOString(),
    nowIso: now.toISOString(),
  };
}

export function toDateTimeLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeLocalInputValue(value: string): string | null {
  if (!value.trim()) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function formatTaskDueDate(iso: string | null, timeZone = 'UTC'): string {
  if (!iso) return 'No due date';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toLocaleDateString();
  }
}
