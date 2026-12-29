import mongoose from 'mongoose';

export type DatabaseConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'connecting'
  | 'disconnecting';

const READY_STATE_MAP: Record<number, DatabaseConnectionStatus> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;

function redactMongoUri(uri: string): string {
  return uri.replace(/\/\/([^:@/]+):([^@/]+)@/, '//***:***@');
}

function registerConnectionListeners(): void {
  if (listenersRegistered) {
    return;
  }
  listenersRegistered = true;

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    console.log('MongoDB reconnected');
  });

  mongoose.connection.on('error', (error: unknown) => {
    const message = error instanceof Error ? error.message : 'Unknown MongoDB error';
    console.error('MongoDB connection error:', message);
  });
}

export function getDatabaseStatus(): DatabaseConnectionStatus {
  return READY_STATE_MAP[mongoose.connection.readyState] ?? 'disconnected';
}

export async function connectDatabase(uri?: string): Promise<boolean> {
  if (!uri) {
    console.warn('MONGODB_URI is not set. Skipping MongoDB connection.');
    return false;
  }

  registerConnectionListeners();

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 10,
    });
    console.log(`Connected to MongoDB (${redactMongoUri(uri)})`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown connection failure';
    console.error(`Failed to connect to MongoDB (${redactMongoUri(uri)}): ${message}`);
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

function isUnsupportedTransactionError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const err = error as { code?: unknown; codeName?: unknown; message?: unknown };
  if (err.code === 20 || err.codeName === 'IllegalOperation') {
    return true;
  }
  return (
    typeof err.message === 'string' &&
    err.message.includes('Transaction numbers are only allowed on a replica set member or mongos')
  );
}

/**
 * Executes a multi-document operation inside a MongoDB transaction when supported.
 * Falls back to non-transactional execution only on standalone deployments that
 * explicitly reject transactions; all other errors propagate unchanged.
 */
export async function withOptionalTransaction<T>(
  operation: (session?: mongoose.ClientSession) => Promise<T>,
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } catch (error) {
    if (isUnsupportedTransactionError(error)) {
      return await operation(undefined);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
