import type { User } from '@pls/shared-types';

export interface AuthContext {
  userId: string;
  user: User;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      validatedQuery?: unknown;
    }
  }
}
