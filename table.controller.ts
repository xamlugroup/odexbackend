import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { qrService } from '../services/qr.service';
import { sendSuccess, sendCreated, sendError, sendNotFound } from '../utils/response';

// ── Create Table ───────────────────────────────────────────────────────────────

export const createTable = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const { number, name, capacity } = req.body;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { slug: true },
    });

    if (!restaurant) { sendNotFound(res, 'Restaurant not found'); return; }

    // Check table number uniqueness in restaurant
    const existing = await prisma.table.findFirst({
      where: { restaurantId, number },
    });
    if (existing) {
      sendError(res, `Table ${number} already exists in this restaurant`, 409);
      return;
    }

    // Create table first (get qrToken)
    const table = await prisma.table.create({
      data: { restaurantId, number, name, capacity },
    });

    // Generate QR code
    const qrCode = await qrService.generateTableQR(restaurant.slug, table.qrToken);
    const updatedTable = await prisma.table.update({
      where: { id: table.id },
      data: { qrCode },
    });

    sendCreated(res, {
      ...updatedTable,
      qrUrl: qrService.getTableUrl(restaurant.slug, table.qrToken),
    }, 'Table created with QR code');
  } catch (err) {
    next(err);
  }
};

// ── Get All Tables ─────────────────────────────────────────────────────────────

export const getTables = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;

    const tables = await prisma.table.findMany({
      where: { restaurantId },
      include: {
        _count: { select: { orders: true } },
        orders: {
          where: { status: { in: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY'] } },
          select: { id: true, status: true, total: true },
        },
      },
      orderBy: { number: 'asc' },
    });

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { slug: true },
    });

    const tablesWithUrls = tables.map((t: typeof tables[number]) => ({
      ...t,
      qrUrl: restaurant ? qrService.getTableUrl(restaurant.slug, t.qrToken) : null,
    }));

    sendSuccess(res, tablesWithUrls);
  } catch (err) {
    next(err);
  }
};

// ── Get Table by QR Token (public - for customer scanning) ─────────────────────

export const getTableByQrToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { slug, qrToken } = req.params;

    const table = await prisma.table.findFirst({
      where: {
        qrToken,
        restaurant: { slug },
        isActive: true,
      },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            coverUrl: true,
            isOpen: true,
            currency: true,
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
        },
      },
    });

    if (!table) {
      sendNotFound(res, 'Table not found or inactive');
      return;
    }

    sendSuccess(res, {
      table: {
        id: table.id,
        number: table.number,
        name: table.name,
        status: table.status,
      },
      restaurant: table.restaurant,
    });
  } catch (err) {
    next(err);
  }
};

// ── Update Table ───────────────────────────────────────────────────────────────

export const updateTable = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { tableId } = req.params;

    const table = await prisma.table.update({
      where: { id: tableId },
      data: req.body,
    });

    sendSuccess(res, table, 'Table updated');
  } catch (err) {
    next(err);
  }
};

// ── Regenerate QR Code ─────────────────────────────────────────────────────────

export const regenerateQrCode = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { tableId } = req.params;

    const table = await prisma.table.findUnique({
      where: { id: tableId },
      include: { restaurant: { select: { slug: true } } },
    });

    if (!table) { sendNotFound(res, 'Table not found'); return; }

    const { v4: uuidv4 } = await import('uuid');
    const newToken = uuidv4();
    const qrCode = await qrService.generateTableQR(table.restaurant.slug, newToken);

    const updated = await prisma.table.update({
      where: { id: tableId },
      data: { qrToken: newToken, qrCode },
    });

    sendSuccess(res, {
      ...updated,
      qrUrl: qrService.getTableUrl(table.restaurant.slug, newToken),
    }, 'QR code regenerated');
  } catch (err) {
    next(err);
  }
};

// ── Delete Table ───────────────────────────────────────────────────────────────

export const deleteTable = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { tableId } = req.params;

    await prisma.table.update({
      where: { id: tableId },
      data: { isActive: false },
    });

    sendSuccess(res, null, 'Table deactivated');
  } catch (err) {
    next(err);
  }
};
