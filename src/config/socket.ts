import { Server as SocketServer, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import { verifyAccessToken } from '../utils/jwt';
import { logger } from '../utils/logger';
import { config } from '../config';

let io: SocketServer;

export const initSocketServer = (httpServer: HttpServer): SocketServer => {
  io = new SocketServer(httpServer, {
    cors: {
      origin: config.urls.frontend,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use((socket: Socket, next: (err?: Error) => void) => {
    // Auth is optional for customers (they may not have tokens)
    const token = socket.handshake.auth?.token;
    if (token) {
      try {
        const payload = verifyAccessToken(token);
        socket.data.user = payload;
      } catch {
        // Invalid token — allow as unauthenticated
      }
    }
    next();
  });

  io.on('connection', (socket: Socket) => {
    logger.info(`Socket connected: ${socket.id}`);

    // Restaurant staff join their restaurant room
    socket.on('join_restaurant', (restaurantId: string) => {
      if (socket.data.user) {
        socket.join(`restaurant:${restaurantId}`);
        logger.info(`Socket ${socket.id} joined restaurant:${restaurantId}`);
      }
    });

    // Customer joins order tracking room
    socket.on('track_order', (orderId: string) => {
      socket.join(`order:${orderId}`);
      logger.info(`Socket ${socket.id} tracking order:${orderId}`);
    });

    // Kitchen screen joins kitchen room
    socket.on('join_kitchen', (restaurantId: string) => {
      if (socket.data.user) {
        socket.join(`kitchen:${restaurantId}`);
      }
    });

    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: ${socket.id}`);
    });
  });

  logger.info('✅ Socket.io initialized');
  return io;
};

export const getSocketServer = (): SocketServer => {
  if (!io) throw new Error('Socket server not initialized');
  return io;
};
