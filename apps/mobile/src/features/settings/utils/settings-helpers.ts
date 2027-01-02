import { updatePreferencesSchema, updateProfileSchema } from '@pls/shared-validation';

export const COMMON_IANA_TIMEZONES: string[] = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Seoul',
  'Asia/Jakarta',
  'Asia/Bangkok',
  'Asia/Karachi',
  'Asia/Dhaka',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Amsterdam',
  'Europe/Zurich',
  'Europe/Moscow',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Vancouver',
  'America/Sao_Paulo',
  'America/Mexico_City',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Pacific/Auckland',
  'Africa/Johannesburg',
  'Africa/Cairo',
];

export function getAvailableTimeZones(): string[] {
  const intlAny = Intl as unknown as {
    supportedValuesOf?: (key: string) => string[];
  };
  try {
    if (typeof intlAny.supportedValuesOf === 'function') {
      const supported = intlAny.supportedValuesOf('timeZone');
      if (Array.isArray(supported) && supported.length > 0) {
        return supported.includes('UTC') ? supported : ['UTC', ...supported];
      }
    }
  } catch {
    // Fall back to curated list
  }
  return COMMON_IANA_TIMEZONES;
}

export function isValidIanaTimeZone(timeZone: string): boolean {
  const trimmed = timeZone.trim();
  if (trimmed.length === 0 || trimmed.length > 100) {
    return false;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function filterTimeZones(zones: string[], search: string): string[] {
  const q = search.trim().toLowerCase();
  if (!q) return zones;
  return zones.filter((tz) => tz.toLowerCase().includes(q));
}

export function validateProfileName(
  rawName: string,
): { ok: true; name: string } | { ok: false; error: string } {
  const parsed = updateProfileSchema.safeParse({ name: rawName });
  if (!parsed.success || !parsed.data.name) {
    return {
      ok: false,
      error:
        parsed.error?.issues[0]?.message ?? 'Name must be between 2 and 100 characters.',
    };
  }
  return { ok: true, name: parsed.data.name };
}

export function validateDailySummaryTime(
  rawTime: string,
): { ok: true; time: string } | { ok: false; error: string } {
  const trimmed = rawTime.trim();
  const parsed = updatePreferencesSchema.safeParse({ dailySummaryTime: trimmed });
  if (!parsed.success || !parsed.data.dailySummaryTime) {
    return {
      ok: false,
      error:
        parsed.error?.issues[0]?.message ??
        'Daily summary time must be in HH:mm format (e.g. 09:00).',
    };
  }
  return { ok: true, time: parsed.data.dailySummaryTime };
}
