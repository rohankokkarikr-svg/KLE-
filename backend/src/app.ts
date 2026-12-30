import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { generalRateLimiter } from './middleware/rateLimit.js';
import { adminRouter } from './routes/admin.routes.js';
import { announcementsRouter } from './routes/announcements.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { chatRouter } from './routes/chat.routes.js';
import { collegeRouter } from './routes/college.routes.js';
import { documentsRouter } from './routes/documents.routes.js';
import { eventsRouter } from './routes/events.routes.js';
import { knowledgeRouter } from './routes/knowledge.routes.js';
import { studyPlannerRouter } from './routes/studyPlanner.routes.js';
import { sendSuccess } from './utils/http.js';

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  const configured = env.FRONTEND_URL.split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  if (configured.includes(origin)) return true;
  if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) return true;
  if (
    process.env.VERCEL_PROJECT_PRODUCTION_URL &&
    origin === `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  ) {
    return true;
  }
  return false;
}

export function configureApp(app: Express): Express {
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin not allowed by CORS: ${origin}`));
        }
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', generalRateLimiter);

  app.get('/api/health', (_req, res) => {
    sendSuccess(res, {
      service: 'campusgenie-backend',
      status: 'ok',
      supabaseConfigured: env.isSupabaseConfigured,
      geminiConfigured: env.isGeminiConfigured,
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/college', collegeRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/announcements', announcementsRouter);
  app.use('/api/documents', documentsRouter);
  app.use('/api/knowledge', knowledgeRouter);
  app.use('/api/study-planner', studyPlannerRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export function createApp(): Express {
  return configureApp(express());
}

export default createApp();
