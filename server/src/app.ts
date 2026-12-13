import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import mongoSanitize from 'express-mongo-sanitize';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { aiRouter, analyticsRouter, auditLogRouter, healthRouter, reportRouter } from './routes/analyticsAiRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { announcementRouter, eventRouter, meetingRouter, notificationRouter, pollRouter } from './routes/communityRoutes.js';
import { documentRouter } from './routes/documentRoutes.js';
import {
  approvalRouter,
  budgetRouter,
  expenseRouter,
  financeRouter,
  incomeRouter,
  invoiceRouter,
  maintenanceRouter,
  paymentRouter,
  receiptRouter,
} from './routes/financeRoutes.js';
import { conversationRouter, messageRouter } from './routes/messagingRoutes.js';
import { assetRouter, complaintRouter, projectRouter, taskRouter, workOrderRouter, workerRouter } from './routes/operationsRoutes.js';
import { familyRouter, membershipRouter, ownerRouter, tenantRouter, userRouter } from './routes/residentRoutes.js';
import { amenityRouter, bookingRouter, parkingRouter, vehicleRouter, visitorRouter } from './routes/smartFeaturesRoutes.js';
import { settingsRouter, societyRouter } from './routes/societyRoutes.js';
import { floorRouter, flatRouter, presidentRouter, wingRouter } from './routes/wingRoutes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(mongoSanitize());

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.use('/api', apiRateLimiter);

  const swaggerSpec = swaggerJsdoc({
    definition: {
      openapi: '3.0.0',
      info: {
        title: 'Smart Flat Management System API',
        version: '1.0.0',
        description: 'REST API for Main President, Wing President, and Flat Member modules.',
      },
      servers: [{ url: `http://localhost:${env.PORT}/api` }],
    },
    apis: [],
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  // Mount REST API endpoints
  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/societies', societyRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/wings', wingRouter);
  app.use('/api/floors', floorRouter);
  app.use('/api/flats', flatRouter);
  app.use('/api/presidents', presidentRouter);
  app.use('/api/users', userRouter);
  app.use('/api/memberships', membershipRouter);
  app.use('/api/owners', ownerRouter);
  app.use('/api/tenants', tenantRouter);
  app.use('/api/family-members', familyRouter);
  app.use('/api/maintenance', maintenanceRouter);
  app.use('/api/invoices', invoiceRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/receipts', receiptRouter);
  app.use('/api/finance', financeRouter);
  app.use('/api/income', incomeRouter);
  app.use('/api/expenses', expenseRouter);
  app.use('/api/budgets', budgetRouter);
  app.use('/api/approvals', approvalRouter);
  app.use('/api/complaints', complaintRouter);
  app.use('/api/workers', workerRouter);
  app.use('/api/work-orders', workOrderRouter);
  app.use('/api/assets', assetRouter);
  app.use('/api/projects', projectRouter);
  app.use('/api/tasks', taskRouter);
  app.use('/api/events', eventRouter);
  app.use('/api/meetings', meetingRouter);
  app.use('/api/polls', pollRouter);
  app.use('/api/votes', pollRouter);
  app.use('/api/announcements', announcementRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api/conversations', conversationRouter);
  app.use('/api/messages', messageRouter);
  app.use('/api/documents', documentRouter);
  app.use('/api/vehicles', vehicleRouter);
  app.use('/api/parking', parkingRouter);
  app.use('/api/visitors', visitorRouter);
  app.use('/api/amenities', amenityRouter);
  app.use('/api/bookings', bookingRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/reports', reportRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/audit-logs', auditLogRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
