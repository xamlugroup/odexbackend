import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { sendSuccess, sendCreated, sendNotFound } from '../utils/response';

// ── CATEGORIES ─────────────────────────────────────────────────────────────────

export const createCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const category = await prisma.menuCategory.create({
      data: { restaurantId, ...req.body },
    });
    sendCreated(res, category, 'Category created');
  } catch (err) { next(err); }
};

export const getCategories = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const includeItems = req.query.includeItems === 'true';

    const categories = await prisma.menuCategory.findMany({
      where: { restaurantId },
      include: includeItems
        ? { items: { orderBy: { sortOrder: 'asc' } } }
        : { _count: { select: { items: true } } },
      orderBy: { sortOrder: 'asc' },
    });

    sendSuccess(res, categories);
  } catch (err) { next(err); }
};

export const updateCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { categoryId } = req.params;
    const category = await prisma.menuCategory.update({
      where: { id: categoryId },
      data: req.body,
    });
    sendSuccess(res, category, 'Category updated');
  } catch (err) { next(err); }
};

export const deleteCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { categoryId } = req.params;
    await prisma.menuCategory.delete({ where: { id: categoryId } });
    sendSuccess(res, null, 'Category deleted');
  } catch (err) { next(err); }
};

// ── MENU ITEMS ─────────────────────────────────────────────────────────────────

export const createMenuItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const item = await prisma.menuItem.create({
      data: { restaurantId, ...req.body },
      include: { category: { select: { name: true } } },
    });
    sendCreated(res, item, 'Menu item created');
  } catch (err) { next(err); }
};

export const getMenuItems = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const { categoryId, status } = req.query;

    const items = await prisma.menuItem.findMany({
      where: {
        restaurantId,
        ...(categoryId ? { categoryId: categoryId as string } : {}),
        ...(status ? { status: status as 'AVAILABLE' | 'UNAVAILABLE' | 'OUT_OF_STOCK' } : {}),
      },
      include: { category: { select: { id: true, name: true } } },
      orderBy: [{ categoryId: 'asc' }, { sortOrder: 'asc' }],
    });

    sendSuccess(res, items);
  } catch (err) { next(err); }
};

export const getMenuItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { itemId } = req.params;
    const item = await prisma.menuItem.findUnique({
      where: { id: itemId },
      include: { category: true },
    });
    if (!item) { sendNotFound(res, 'Menu item not found'); return; }
    sendSuccess(res, item);
  } catch (err) { next(err); }
};

export const updateMenuItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { itemId } = req.params;
    const item = await prisma.menuItem.update({
      where: { id: itemId },
      data: req.body,
      include: { category: { select: { name: true } } },
    });
    sendSuccess(res, item, 'Menu item updated');
  } catch (err) { next(err); }
};

export const deleteMenuItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { itemId } = req.params;
    await prisma.menuItem.delete({ where: { id: itemId } });
    sendSuccess(res, null, 'Menu item deleted');
  } catch (err) { next(err); }
};

export const toggleItemAvailability = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { itemId } = req.params;
    const item = await prisma.menuItem.findUnique({ where: { id: itemId } });
    if (!item) { sendNotFound(res); return; }

    const newStatus = item.status === 'AVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE';
    const updated = await prisma.menuItem.update({
      where: { id: itemId },
      data: { status: newStatus },
    });

    sendSuccess(res, updated, `Item is now ${newStatus.toLowerCase()}`);
  } catch (err) { next(err); }
};
