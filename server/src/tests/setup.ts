import fs from 'fs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll } from 'vitest';

let mongoServer: MongoMemoryServer | null = null;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test_jwt_secret_key_for_vitest_suite_12345';
  process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_vitest_suite_12345';

  const winMongod = 'C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe';
  const hasSystemBinary = fs.existsSync(winMongod);

  mongoServer = await MongoMemoryServer.create(
    hasSystemBinary
      ? { binary: { systemBinary: winMongod } }
      : undefined
  );
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});
