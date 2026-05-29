import http from 'http';
import app from './app';
import { config } from './config';
import { connectDatabase } from './config/database';
import { initSocketServer } from './config/socket';
import { logger } from './utils/logger';

const server = http.createServer(app);

initSocketServer(server);

const start = async (): Promise<void> => {
  await connectDatabase();

  server.listen(config.port, () => {
    logger.info(`🚀 ODEX backend running on port ${config.port} [${config.env}]`);
    logger.info(`📡 API available at http://localhost:${config.port}${config.apiPrefix}`);
  });
};

process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

start().catch((err) => {
  logger.error('Failed to start server:', err);
  process.exit(1);
});
