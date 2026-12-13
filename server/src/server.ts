import http from 'http';
import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startCronJobs } from './jobs/cronJobs.js';
import { initSocketServer } from './sockets/socketServer.js';

async function bootstrap() {
  await connectDatabase(env.MONGODB_URI);

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);
  startCronJobs();

  httpServer.listen(env.PORT, () => {
    logger.info(`Smart Flat Management Server running on http://localhost:${env.PORT}`);
    logger.info(`Swagger API Docs available at http://localhost:${env.PORT}/api/docs`);
  });
}

bootstrap().catch((err) => {
  logger.error('Failed to start server', err);
  process.exit(1);
});
