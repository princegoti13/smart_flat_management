import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

let supportsTransactionsCache: boolean | null = null;

export async function connectDatabase(uri = env.MONGODB_URI): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
  });
  logger.info(`Connected to MongoDB: ${mongoose.connection.name}`);
  await detectTransactionSupport();
  return mongoose;
}

export async function disconnectDatabase(): Promise<void> {
  supportsTransactionsCache = null;
  await mongoose.disconnect();
}

export async function detectTransactionSupport(): Promise<boolean> {
  if (supportsTransactionsCache !== null) {
    return supportsTransactionsCache;
  }
  try {
    const admin = mongoose.connection.db?.admin();
    if (!admin) {
      supportsTransactionsCache = false;
      return false;
    }
    const hello = await admin.command({ hello: 1 });
    supportsTransactionsCache = Boolean(hello.setName || hello.msg === 'isdbgrid');
    return supportsTransactionsCache;
  } catch {
    supportsTransactionsCache = false;
    return false;
  }
}

export async function withOptionalTransaction<T>(
  fn: (session: mongoose.ClientSession | null) => Promise<T>
): Promise<T> {
  const canTransact = await detectTransactionSupport();
  if (!canTransact) {
    return fn(null);
  }
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
