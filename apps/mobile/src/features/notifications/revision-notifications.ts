import type { Revision } from '@pls/shared-types';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  buildDueDateIsoForDateKey,
  getCalendarDateKey,
  resolveSafeTimeZone,
} from '../../utils/calendar-dates';

export const REVISION_CHANNEL_ID = 'revision-reminders';
export const REVISION_NOTIFICATION_PREFIX = 'pls-revision-';
export const MAX_SCHEDULED_REVISION_NOTIFICATIONS = 25;

export type NotificationPermissionState = 'granted' | 'denied' | 'undetermined';

export interface NotificationTarget {
  revisionId: string;
  taskId: string | null;
  roadmapNodeId: string | null;
}

export interface NotificationsAdapter {
  platformOs: string;
  getPermissionsAsync: () => Promise<{ status: string }>;
  requestPermissionsAsync: () => Promise<{ status: string }>;
  setNotificationChannelAsync: (
    channelId: string,
    channel: Notifications.NotificationChannelInput,
  ) => Promise<unknown>;
  getAllScheduledNotificationsAsync: () => Promise<
    Array<{ identifier: string }>
  >;
  cancelScheduledNotificationAsync: (identifier: string) => Promise<void>;
  scheduleNotificationAsync: (
    request: Notifications.NotificationRequestInput,
  ) => Promise<string>;
}

const defaultAdapter: NotificationsAdapter = {
  platformOs: Platform.OS,
  getPermissionsAsync: () => Notifications.getPermissionsAsync(),
  requestPermissionsAsync: () => Notifications.requestPermissionsAsync(),
  setNotificationChannelAsync: (channelId, channel) =>
    Notifications.setNotificationChannelAsync(channelId, channel),
  getAllScheduledNotificationsAsync: () =>
    Notifications.getAllScheduledNotificationsAsync(),
  cancelScheduledNotificationAsync: (identifier) =>
    Notifications.cancelScheduledNotificationAsync(identifier),
  scheduleNotificationAsync: (request) =>
    Notifications.scheduleNotificationAsync(request),
};

export function configureForegroundNotificationHandler(): void {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {
    // Ignore in environments where native notifications module is unavailable
  }
}

export async function ensureAndroidRevisionChannel(
  adapter: NotificationsAdapter = defaultAdapter,
): Promise<void> {
  if (adapter.platformOs !== 'android') return;
  try {
    await adapter.setNotificationChannelAsync(REVISION_CHANNEL_ID, {
      name: 'Revision Reminders',
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#4f46e5',
    });
  } catch {
    // Gracefully ignore channel errors in Expo Go / unsupported environments
  }
}

export async function getRevisionNotificationPermission(
  adapter: NotificationsAdapter = defaultAdapter,
): Promise<NotificationPermissionState> {
  try {
    const res = await adapter.getPermissionsAsync();
    if (res.status === 'granted') return 'granted';
    if (res.status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'denied';
  }
}

export async function requestRevisionNotificationPermission(
  adapter: NotificationsAdapter = defaultAdapter,
): Promise<NotificationPermissionState> {
  try {
    await ensureAndroidRevisionChannel(adapter);
    const current = await adapter.getPermissionsAsync();
    if (current.status === 'granted') return 'granted';
    const next = await adapter.requestPermissionsAsync();
    if (next.status === 'granted') return 'granted';
    if (next.status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'denied';
  }
}

export function computeRevisionReminderTriggerDate(
  revision: Revision,
  timeZone = 'UTC',
  now = new Date(),
): Date | null {
  if (revision.status !== 'pending') {
    return null;
  }

  const safeTz = resolveSafeTimeZone(timeZone);
  let dateKey: string;
  try {
    dateKey = getCalendarDateKey(revision.scheduledDate, safeTz);
  } catch {
    return null;
  }

  const targetIso = buildDueDateIsoForDateKey(dateKey, safeTz);
  const targetDate = new Date(targetIso);

  if (targetDate.getTime() > now.getTime()) {
    return targetDate;
  }

  // If the revision is scheduled for today in the user's timezone and 09:00 has passed,
  // schedule 5 minutes from now so today's reminder is still delivered without past-date errors.
  const todayKey = getCalendarDateKey(now, safeTz);
  if (dateKey === todayKey) {
    return new Date(now.getTime() + 5 * 60 * 1000);
  }

  return null;
}

export async function cancelAllManagedRevisionNotifications(
  adapter: NotificationsAdapter = defaultAdapter,
): Promise<number> {
  let cancelled = 0;
  try {
    const scheduled = await adapter.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      if (item.identifier.startsWith(REVISION_NOTIFICATION_PREFIX)) {
        await adapter.cancelScheduledNotificationAsync(item.identifier);
        cancelled++;
      }
    }
  } catch {
    // Gracefully handle unavailable native scheduler
  }
  return cancelled;
}

export async function cancelRevisionNotification(
  revisionId: string,
  adapter: NotificationsAdapter = defaultAdapter,
): Promise<void> {
  try {
    await adapter.cancelScheduledNotificationAsync(
      `${REVISION_NOTIFICATION_PREFIX}${revisionId}`,
    );
  } catch {
    // Ignore if not scheduled or unavailable
  }
}

export interface SyncRevisionNotificationsParams {
  revisions: Revision[];
  notificationsEnabled: boolean;
  timeZone: string;
  now?: Date;
  adapter?: NotificationsAdapter;
}

export interface SyncRevisionNotificationsResult {
  permission: NotificationPermissionState;
  scheduledCount: number;
  cancelledCount: number;
  skippedReason?: 'disabled' | 'permission_not_granted';
}

export async function syncRevisionNotifications({
  revisions,
  notificationsEnabled,
  timeZone,
  now = new Date(),
  adapter = defaultAdapter,
}: SyncRevisionNotificationsParams): Promise<SyncRevisionNotificationsResult> {
  if (!notificationsEnabled) {
    const cancelledCount = await cancelAllManagedRevisionNotifications(adapter);
    return {
      permission: await getRevisionNotificationPermission(adapter),
      scheduledCount: 0,
      cancelledCount,
      skippedReason: 'disabled',
    };
  }

  const permission = await getRevisionNotificationPermission(adapter);
  if (permission !== 'granted') {
    return {
      permission,
      scheduledCount: 0,
      cancelledCount: 0,
      skippedReason: 'permission_not_granted',
    };
  }

  await ensureAndroidRevisionChannel(adapter);

  // Clear previously managed revision reminders so completed/cancelled/rescheduled
  // revisions never leave stale or duplicate notifications behind.
  const cancelledCount = await cancelAllManagedRevisionNotifications(adapter);

  const pendingRevisions = revisions
    .filter((r) => r.status === 'pending')
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .slice(0, MAX_SCHEDULED_REVISION_NOTIFICATIONS);

  const seenIds = new Set<string>();
  let scheduledCount = 0;

  for (const rev of pendingRevisions) {
    if (seenIds.has(rev.id)) continue;
    seenIds.add(rev.id);

    const triggerDate = computeRevisionReminderTriggerDate(rev, timeZone, now);
    if (!triggerDate) continue;

    const identifier = `${REVISION_NOTIFICATION_PREFIX}${rev.id}`;
    try {
      await adapter.scheduleNotificationAsync({
        identifier,
        content: {
          title: 'Revision Reminder',
          body: `${rev.sourceTitle} (Revision #${rev.revisionNumber})`,
          data: {
            revisionId: rev.id,
            taskId: rev.taskId,
            roadmapNodeId: rev.roadmapNodeId,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
          ...(adapter.platformOs === 'android'
            ? { channelId: REVISION_CHANNEL_ID }
            : {}),
        },
      });
      scheduledCount++;
    } catch {
      // Skip individual scheduling failures safely
    }
  }

  return {
    permission,
    scheduledCount,
    cancelledCount,
  };
}

export function extractNotificationTarget(
  data: Record<string, unknown> | undefined | null,
): NotificationTarget | null {
  if (!data || typeof data.revisionId !== 'string') return null;
  return {
    revisionId: data.revisionId,
    taskId: typeof data.taskId === 'string' ? data.taskId : null,
    roadmapNodeId: typeof data.roadmapNodeId === 'string' ? data.roadmapNodeId : null,
  };
}
