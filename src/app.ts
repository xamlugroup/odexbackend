import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config';
import { generalLimiter } from './middleware/rateLimit.middleware';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import authRoutes from './routes/auth.routes';
import restaurantRoutes from './routes/restaurant.routes';
import { logger } from './utils/logger';

const app = express();

// ── Security ───────────────────────────────────────────────────────────────────

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

app.use(cors({
  origin: [config.urls.frontend, 'http://localhost:3001', 'http://localhost:5173'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ── Middleware ─────────────────────────────────────────────────────────────────

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(generalLimiter);

// HTTP logging
app.use(
  morgan('combined', {
    stream: { write: (msg: string) => logger.http(msg.trim()) },
    skip: () => config.env === 'test',
  })
);

// ── Health Check ───────────────────────────────────────────────────────────────

app.get('/health', (_req: import('express').Request, res: import('express').Response) => {
  res.json({
    status: 'ok',
    service: 'odex-backend',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    environment: config.env,
  });
});

// ── API Routes ─────────────────────────────────────────────────────────────────

app.use(`${config.apiPrefix}/auth`, authRoutes);
app.use(`${config.apiPrefix}/restaurants`, restaurantRoutes);

// ── Error Handling ─────────────────────────────────────────────────────────────

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
