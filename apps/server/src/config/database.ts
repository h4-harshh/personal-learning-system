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

export function getDatabaseStatus(): DatabaseConnectionStatus {
  return READY_STATE_MAP[mongoose.connection.readyState] ?? 'disconnected';
}

export async function connectDatabase(uri?: string): Promise<boolean> {
  if (!uri) {
    console.warn('MONGODB_URI is not set. Skipping MongoDB connection.');
    return false;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    console.log('Connected to MongoDB');
    return true;
  } catch (error) {
    console.error('Failed to connect to MongoDB:', error);
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
