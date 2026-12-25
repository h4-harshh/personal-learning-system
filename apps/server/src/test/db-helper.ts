import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongoServer: MongoMemoryServer | null = null;

const BINARY_CACHE_DIR = path.resolve(process.cwd(), '../../node_modules/.cache/mongodb-binaries');

export async function startTestDatabase(): Promise<void> {
  mongoServer = await MongoMemoryServer.create({
    binary: {
      downloadDir: BINARY_CACHE_DIR,
    },
  });
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
}

export async function clearTestDatabase(): Promise<void> {
  const collections = mongoose.connection.collections;
  for (const collection of Object.values(collections)) {
    await collection.deleteMany({});
  }
}

export async function stopTestDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}
