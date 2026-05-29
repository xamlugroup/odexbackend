import { Request, Response, NextFunction } from 'express';
import { RestaurantStatus, UserRole } from '@prisma/client';
import { prisma } from '../config/database';
import { sendSuccess, sendCreated, sendError, sendNotFound } from '../utils/response';
import { generateUniqueSlug, paginate, buildPaginationMeta } from '../utils/helpers';
import { qrService } from '../services/qr.service';

// ── Create Restaurant ──────────────────────────────────────────────────────────

export const createRestaurant = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, description, phone, email, address, city } = req.body;
    const ownerId = req.user!.userId;

    const slug = await generateUniqueSlug(name, async (s) => {
      const exists = await prisma.restaurant.findUnique({ where: { slug: s } });
      return !!exists;
    });

    const restaurant = await prisma.restaurant.create({
      data: {
        ownerId,
        name,
        slug,
        description,
        phone,
        email,
        address,
        city: city || 'Dakar',
        status: RestaurantStatus.ACTIVE,
      },
    });

    sendCreated(res, restaurant, 'Restaurant created successfully');
  } catch (err) {
    next(err);
  }
};

// ── Get My Restaurants ─────────────────────────────────────────────────────────

export const getMyRestaurants = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const restaurants = await prisma.restaurant.findMany({
      where: { ownerId: req.user!.userId },
      include: {
        _count: { select: { tables: true, orders: true, menuItems: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    sendSuccess(res, restaurants);
  } catch (err) {
    next(err);
  }
};

// ── Get Restaurant by ID ───────────────────────────────────────────────────────

export const getRestaurant = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      include: {
        owner: { select: { id: true, email: true, phone: true, profile: true } },
        _count: { select: { tables: true, orders: true, menuItems: true, staff: true } },
      },
    });

    if (!restaurant) {
      sendNotFound(res, 'Restaurant not found');
      return;
    }

    sendSuccess(res, restaurant);
  } catch (err) {
    next(err);
  }
};

// ── Get Restaurant by Slug (public) ───────────────────────────────────────────

export const getRestaurantBySlug = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { slug } = req.params;

    const restaurant = await prisma.restaurant.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        logoUrl: true,
        coverUrl: true,
        city: true,
        currency: true,
        isOpen: true,
        openingHours: true,
        categories: {
          where: { status: 'ACTIVE' },
          orderBy: { sortOrder: 'asc' },
          include: {
            items: {
              where: { status: 'AVAILABLE' },
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
      },
    });

    if (!restaurant || restaurant.categories === undefined) {
      sendNotFound(res, 'Restaurant not found');
      return;
    }

    sendSuccess(res, restaurant);
  } catch (err) {
    next(err);
  }
};

// ── Update Restaurant ──────────────────────────────────────────────────────────

export const updateRestaurant = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;

    const restaurant = await prisma.restaurant.update({
      where: { id: restaurantId },
      data: req.body,
    });

    sendSuccess(res, restaurant, 'Restaurant updated');
  } catch (err) {
    next(err);
  }
};

// ── Toggle Open/Closed ─────────────────────────────────────────────────────────

export const toggleRestaurantStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { isOpen: true },
    });

    if (!restaurant) { sendNotFound(res); return; }

    const updated = await prisma.restaurant.update({
      where: { id: restaurantId },
      data: { isOpen: !restaurant.isOpen },
    });

    sendSuccess(res, { isOpen: updated.isOpen }, `Restaurant is now ${updated.isOpen ? 'open' : 'closed'}`);
  } catch (err) {
    next(err);
  }
};

// ── Dashboard Stats ────────────────────────────────────────────────────────────

export const getDashboardStats = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      todayOrders,
      todayRevenue,
      activeTables,
      totalTables,
      pendingOrders,
      recentOrders,
    ] = await Promise.all([
      prisma.order.count({
        where: { restaurantId, createdAt: { gte: today } },
      }),
      prisma.order.aggregate({
        where: {
          restaurantId,
          createdAt: { gte: today },
          paymentStatus: 'PAID',
        },
        _sum: { total: true },
      }),
      prisma.table.count({
        where: { restaurantId, status: 'OCCUPIED', isActive: true },
      }),
      prisma.table.count({
        where: { restaurantId, isActive: true },
      }),
      prisma.order.count({
        where: { restaurantId, status: { in: ['PENDING', 'CONFIRMED', 'PREPARING'] } },
      }),
      prisma.order.findMany({
        where: { restaurantId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          table: { select: { number: true, name: true } },
          items: { include: { menuItem: { select: { name: true } } } },
        },
      }),
    ]);

    sendSuccess(res, {
      today: {
        orders: todayOrders,
        revenue: todayRevenue._sum.total || 0,
      },
      tables: {
        active: activeTables,
        total: totalTables,
      },
      pendingOrders,
      recentOrders,
    });
  } catch (err) {
    next(err);
  }
};
