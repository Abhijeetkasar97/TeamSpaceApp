import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;

export const connectDatabase = async (uriOverride) => {
  mongoose.set('strictQuery', true);

  let uri = uriOverride || env.mongoUri;

  if (!uri && env.useInMemoryDb) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    console.log('[DB] Using in-memory MongoDB instance');
  }

  if (!uri) {
    uri = 'mongodb://127.0.0.1:27017/teamspace';
  }

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[DB] Connected to MongoDB: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    if (env.nodeEnv !== 'production' && !uriOverride) {
      console.warn(`[DB] Failed connecting to ${uri} (${error.message}). Falling back to in-memory MongoDB for local development...`);
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create();
      const memUri = memoryServer.getUri();
      const conn = await mongoose.connect(memUri);
      console.log(`[DB] Connected to in-memory MongoDB: ${conn.connection.host}/${conn.connection.name}`);
      return conn;
    }
    throw error;
  }
};

export const disconnectDatabase = async () => {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
};
