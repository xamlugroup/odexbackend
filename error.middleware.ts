import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import { sendError, sendServerError } from '../utils/response';

export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 400,
    public errors?: unknown[]
  ) {
    super(message);
    this.name = 'AppError';
  }
}

interface PrismaKnownError extends Error {
  code: string;
  meta?: { target?: string[] };
}

const isPrismaKnownError = (err: unknown): err is PrismaKnownError =>
  err instanceof Error && err.constructor.name === 'PrismaClientKnownRequestError';

const isPrismaValidationError = (err: unknown): err is Error =>
  err instanceof Error && err.constructor.name === 'PrismaClientValidationError';

export const notFoundHandler = (req: Request, res: Response): void => {
  sendError(res, `Route ${req.method} ${req.path} not found`, 404);
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (err instanceof Error) {
    logger.error('Error:', { message: err.message, stack: err.stack });
  } else {
    logger.error('Unknown error:', err);
  }

  // Known application error
  if (err instanceof AppError) {
    sendError(res, err.message, err.statusCode, err.errors);
    return;
  }

  // Prisma known request errors
  if (isPrismaKnownError(err)) {
    if (err.code === 'P2002') {
      const field = err.meta?.target?.join(', ');
      sendError(res, `${field || 'Value'} already exists`, 409);
      return;
    }
    if (err.code === 'P2025') {
      sendError(res, 'Record not found', 404);
      return;
    }
  }

  if (isPrismaValidationError(err)) {
    sendError(res, 'Invalid data provided', 400);
    return;
  }

  // JWT errors
  if (err instanceof Error) {
    if (err.name === 'JsonWebTokenError') {
      sendError(res, 'Invalid token', 401);
      return;
    }
    if (err.name === 'TokenExpiredError') {
      sendError(res, 'Token expired', 401);
      return;
    }
  }

  // Fallback
  sendServerError(res);
};
