import type { Revision } from '@pls/shared-types';
import { useEffect } from 'react';
import { useAuthStore } from '../../store/auth';
import { syncRevisionNotifications } from './revision-notifications';

export function useRevisionNotificationSync(revisions: Revision[] | undefined) {
  const user = useAuthStore((s) => s.user);
  const notificationsEnabled = user?.preferences.notificationsEnabled ?? false;
  const timeZone = user?.preferences.timezone ?? 'UTC';

  useEffect(() => {
    if (!user || !revisions) return;
    void syncRevisionNotifications({
      revisions,
      notificationsEnabled,
      timeZone,
    });
  }, [user, revisions, notificationsEnabled, timeZone]);
}
