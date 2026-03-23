import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';

import { ENV, validateEnv } from './config/env';
import { logger } from './config/logger';
import { testConnection } from './db/pool';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

// Routes
import skusRouter from './api/routes/skus';
import competitorsRouter from './api/routes/competitors';
import analysisRouter from './api/routes/analysis';
import alertsRouter from './api/routes/alerts';
import webhooksRouter from './api/routes/webhooks';
import uploadRouter from './api/routes/upload';
import scraperRouter from './api/routes/scraper';

// Validate environment
validateEnv();

const app = express();

// ============================================================
// SECURITY MIDDLEWARE
// ============================================================
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
    },
  },
}));

app.use(cors({
  origin: ENV.CORS_ORIGIN,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-n8n-secret'],
}));

// ============================================================
// RATE LIMITING
// ============================================================
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,
  message: { success: false, error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

const webhookLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120,
  message: { success: false, error: 'Webhook rate limit exceeded' },
});

// ============================================================
// GENERAL MIDDLEWARE
// ============================================================
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ============================================================
// ROUTES
// ============================================================
app.use('/api', generalLimiter);

/** Health check - no auth required */
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    environment: ENV.NODE_ENV,
  });
});

app.use('/api/skus', skusRouter);
app.use('/api/competitors', competitorsRouter);
app.use('/api/analysis', analysisRouter);
app.use('/api/alerts', alertsRouter);
app.use('/api/webhook', webhookLimiter, webhooksRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/scraper', scraperRouter);

// ============================================================
// ERROR HANDLING
// ============================================================
app.use(notFoundHandler);
app.use(errorHandler);

// ============================================================
// STARTUP
// ============================================================
async function bootstrap(): Promise<void> {
  try {
    await testConnection();
    app.listen(ENV.PORT, () => {
      logger.info(`🚀 Server running on port ${ENV.PORT}`, {
        env: ENV.NODE_ENV,
        port: ENV.PORT,
      });
    });
  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
}

bootstrap();

export default app;
