import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { verifyAccessToken, JwtPayload } from '../utils/jwt';
import { sendUnauthorized, sendForbidden } from '../utils/response';
import { prisma } from '../config/database';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload & { id: string };
    }
  }
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      sendUnauthorized(res, 'No token provided');
      return;
    }

    const token = authHeader.split(' ')[1];
    const payload = verifyAccessToken(token);

    // Check user still exists and is active
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, isActive: true },
    });

    if (!user || !user.isActive) {
      sendUnauthorized(res, 'Account not found or deactivated');
      return;
    }

    req.user = { ...payload, id: payload.userId };
    next();
  } catch {
    sendUnauthorized(res, 'Invalid or expired token');
  }
};

export const authorize = (...roles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendUnauthorized(res);
      return;
    }

    if (!roles.includes(req.user.role as UserRole)) {
      sendForbidden(res, 'Insufficient permissions');
      return;
    }

    next();
  };
};

// Checks user is owner of the restaurant or super admin
export const authorizeRestaurantAccess = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const user = req.user!;

    if (user.role === UserRole.SUPER_ADMIN) {
      next();
      return;
    }

    if (user.role === UserRole.RESTAURANT_OWNER) {
      const restaurant = await prisma.restaurant.findFirst({
        where: { id: restaurantId, ownerId: user.userId },
      });
      if (restaurant) { next(); return; }
    }

    if (user.role === UserRole.STAFF) {
      const staff = await prisma.staffMember.findFirst({
        where: { restaurantId, userId: user.userId, isActive: true },
      });
      if (staff) { next(); return; }
    }

    sendForbidden(res, 'You do not have access to this restaurant');
  } catch {
    sendForbidden(res);
  }
};
