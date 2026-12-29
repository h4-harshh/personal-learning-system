import { API_ROUTES } from '@pls/config';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';

async function bootstrap(): Promise<void> {
  const dbConnected = await connectDatabase(env.MONGODB_URI);
  if (!dbConnected && env.NODE_ENV === 'production') {
    throw new Error('MongoDB connection is required in production');
  }

  const app = createApp();
  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${env.PORT}`);
    console.log(`Health endpoint: http://localhost:${env.PORT}${API_ROUTES.health}`);
  });

  let isShuttingDown = false;
  const shutdown = async (signal: string) => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;
    console.log(`Received ${signal}. Shutting down gracefully...`);

    const forceExitTimer = setTimeout(() => {
      console.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000);
    forceExitTimer.unref();

    server.close(async () => {
      await disconnectDatabase();
      clearTimeout(forceExitTimer);
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown startup error';
  console.error('Failed to start server:', message);
  process.exit(1);
});
