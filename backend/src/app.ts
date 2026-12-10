import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { rateLimit, type Options } from 'express-rate-limit';
import { securityEvent } from './utils/securityLog.js';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/error.js';
import { aiRoutes } from './routes/ai.js';
import { contactRoutes } from './routes/contact.js';
import { authRoutes } from './routes/auth.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { gutScoreRoutes } from './routes/gutScore.js';
import { dataTransferRoutes } from './routes/dataTransfer.js';
import { reportRoutes } from './routes/reports.js';
import { trackingRoutes } from './routes/tracking.js';
import { userRoutes } from './routes/users.js';
import { wellnessRoutes } from './routes/wellness.js';
import { MongoRateLimitStore } from './utils/rateLimitStore.js';

export interface AppOptions {
  authRateLimit?: number;
  demoRateLimit?: number;
  contactRateLimit?: number;
}

const limiterMessage = { success: false, message: 'Too many requests. Wait a little and try again', error: { code: 'RATE_LIMITED' } };
const limitReached: Options['handler'] = (req, res, _next, options) => {
  securityEvent('rate_limited', { ip: req.ip, path: req.originalUrl.split('?')[0], limit: options.limit });
  res.status(options.statusCode).json(limiterMessage);
};

export function createApp(options: AppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(helmet());
  // Only the listed frontends may call the API with cookies. Several origins can be given, comma separated.
  const origins = env.CLIENT_ORIGIN.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
  app.use(cors({ origin: origins, credentials: true, maxAge: 600 }));
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());

  const general = rateLimit({ windowMs: 15 * 60 * 1000, limit: env.NODE_ENV === 'test' ? 10000 : env.API_RATE_LIMIT, standardHeaders: true, legacyHeaders: false, handler: limitReached });
  // The low-volume limits below keep their counters in MongoDB (see utils/rateLimitStore.ts), so they
  // survive restarts and are shared by every API instance. Tests keep them in memory.
  const shared = (prefix: string) => (env.NODE_ENV === 'test' ? {} : { store: new MongoRateLimitStore(prefix) });
  const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: options.authRateLimit ?? (env.NODE_ENV === 'test' ? 10000 : env.AUTH_RATE_LIMIT), standardHeaders: true, legacyHeaders: false, handler: limitReached, ...shared('auth') });
  const demoLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: options.demoRateLimit ?? (env.NODE_ENV === 'test' ? 10000 : env.DEMO_RATE_LIMIT), standardHeaders: true, legacyHeaders: false, handler: limitReached, ...shared('demo') });
  const contactLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: options.contactRateLimit ?? (env.NODE_ENV === 'test' ? 10000 : 5), standardHeaders: true, legacyHeaders: false, handler: limitReached, ...shared('contact') });

  app.get('/health', (_req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({ status: dbUp ? 'ok' : 'degraded', database: dbUp ? 'connected' : 'disconnected' });
  });

  const api = express.Router();
  api.use(general);
  api.use('/auth', authRoutes(authLimiter, demoLimiter));
  api.use('/users', userRoutes());
  api.use('/gut-score', gutScoreRoutes());
  api.use('/ai', aiRoutes());
  api.use('/dashboard', dashboardRoutes());
  api.use('/reports', reportRoutes());
  api.use('/data', dataTransferRoutes());
  api.use('/contact', contactRoutes(contactLimiter));
  api.use('/', trackingRoutes());
  api.use('/', wellnessRoutes());
  app.use('/api/v1', api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
