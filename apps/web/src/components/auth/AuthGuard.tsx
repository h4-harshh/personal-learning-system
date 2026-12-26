import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { bootstrapAuthSession } from '../../lib/api';
import { useAuthStore } from '../../store/auth';
import { LoadingState } from '../ui';

export interface AuthGuardProps {
  redirectTo?: string;
}

/**
 * Protects routes using the backend HttpOnly refresh cookie + in-memory JWT access token.
 */
export function AuthGuard({ redirectTo = '/login' }: AuthGuardProps) {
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

  if (status === 'unauthenticated') {
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  return <Outlet />;
}
