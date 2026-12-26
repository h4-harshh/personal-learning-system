import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { bootstrapAuthSession } from '../../lib/api';
import { useAuthStore } from '../../store/auth';
import { LoadingState } from '../ui';

/**
 * Prevents authenticated users from accessing guest-only routes (/login, /register).
 * Waits for session restoration before deciding whether to redirect.
 */
export function GuestGuard() {
  const location = useLocation();
  const status = useAuthStore((s) => s.status);

  useEffect(() => {
    if (status === 'idle') {
      void bootstrapAuthSession();
    }
  }, [status]);

  if (status === 'idle' || status === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-zinc-950">
        <LoadingState label="Verifying session..." />
      </div>
    );
  }

  if (status === 'authenticated') {
    const from =
      (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
    const target = from?.pathname ? `${from.pathname}${from.search ?? ''}` : '/dashboard';
    return <Navigate to={target} replace />;
  }

  return <Outlet />;
}
