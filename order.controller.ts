import { Request, Response, NextFunction } from 'express';
import { OrderStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { sendSuccess, sendCreated, sendError, sendNotFound } from '../utils/response';
import { generateOrderNumber, paginate, buildPaginationMeta } from '../utils/helpers';
import { getSocketServer } from '../config/socket';
import { smsService } from '../services/sms.service';

// ── Create Order (customer places order via QR) ────────────────────────────────

export const createOrder = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { tableQrToken, restaurantId, customerName, customerPhone, items, notes, paymentMethod } = req.body;

    // Validate restaurant exists and is open
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, name: true, isOpen: true },
    });

    if (!restaurant) { sendNotFound(res, 'Restaurant not found'); return; }
    if (!restaurant.isOpen) {
      sendError(res, 'Restaurant is currently closed', 400);
      return;
    }

    // Validate table
    const table = await prisma.table.findFirst({
      where: { qrToken: tableQrToken, restaurantId, isActive: true },
    });

    if (!table) {
      sendError(res, 'Invalid table QR code', 400);
      return;
    }

    // Validate all menu items exist and are available
    const menuItemIds = items.map((i: { menuItemId: string }) => i.menuItemId);
    const menuItems = await prisma.menuItem.findMany({
      where: { id: { in: menuItemIds }, restaurantId, status: 'AVAILABLE' },
    });

    if (menuItems.length !== menuItemIds.length) {
      sendError(res, 'One or more items are unavailable', 400);
      return;
    }

    // Calculate totals
    type MenuItem = { id: string; name: string; price: number };
    const menuItemMap = new Map<string, MenuItem>(menuItems.map((m) => [m.id, m]));
    let subtotal = 0;
    const orderItems = items.map((item: { menuItemId: string; quantity: number; notes?: string }) => {
      const menuItem = menuItemMap.get(item.menuItemId)!;
      const itemTotal = menuItem.price * item.quantity;
      subtotal += itemTotal;
      return {
        menuItemId: item.menuItemId,
        name: menuItem.name,
        price: menuItem.price,
        quantity: item.quantity,
        notes: item.notes,
      };
    });

    const total = subtotal; // No tax for now (extend as needed)

    // Create order in transaction
    const order = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const newOrder = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          restaurantId,
          tableId: table.id,
          customerId: req.user?.userId || null,
          customerName,
          customerPhone,
          subtotal,
          total,
          notes,
          paymentMethod: paymentMethod || 'CASH',
          items: { create: orderItems },
        },
        include: {
          items: { include: { menuItem: { select: { name: true, price: true } } } },
          table: { select: { number: true, name: true } },
        },
      });

      // Mark table as occupied
      await tx.table.update({
        where: { id: table.id },
        data: { status: 'OCCUPIED' },
      });

      return newOrder;
    });

    // Emit to restaurant's real-time channel
    const io = getSocketServer();
    io.to(`restaurant:${restaurantId}`).emit('new_order', {
      order,
      table: { number: table.number, name: table.name },
    });

    // Send SMS notification if phone provided
    if (customerPhone) {
      smsService.sendOrderUpdate(
        customerPhone,
        `Votre commande ${order.orderNumber} a été reçue! Nous préparons votre repas.`
      ).catch(() => {});
    }

    sendCreated(res, order, 'Order placed successfully');
  } catch (err) {
    next(err);
  }
};

// ── Get Orders for Restaurant ──────────────────────────────────────────────────

export const getOrders = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const { page = 1, limit = 20, status, tableId } = req.query;

    const { skip, take } = paginate(Number(page), Number(limit));

    const where: Record<string, unknown> = { restaurantId };
    if (status) where.status = status;
    if (tableId) where.tableId = tableId;

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          items: { include: { menuItem: { select: { name: true } } } },
          table: { select: { number: true, name: true } },
          payment: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.order.count({ where }),
    ]);

    sendSuccess(res, orders, 'Orders retrieved', 200, buildPaginationMeta(total, Number(page), Number(limit)));
  } catch (err) {
    next(err);
  }
};

// ── Get Single Order ───────────────────────────────────────────────────────────

export const getOrder = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { orderId } = req.params;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: { include: { menuItem: true } },
        table: true,
        payment: true,
        restaurant: { select: { name: true, slug: true } },
      },
    });

    if (!order) { sendNotFound(res, 'Order not found'); return; }
    sendSuccess(res, order);
  } catch (err) {
    next(err);
  }
};

// ── Update Order Status ────────────────────────────────────────────────────────

export const updateOrderStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { orderId } = req.params;
    const { status, estimatedTime, cancelReason } = req.body;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { table: true },
    });

    if (!order) { sendNotFound(res, 'Order not found'); return; }

    const timestamps: Record<string, Date | null> = {};
    if (status === 'CONFIRMED') timestamps.confirmedAt = new Date();
    if (status === 'READY') timestamps.preparedAt = new Date();
    if (status === 'DELIVERED') timestamps.deliveredAt = new Date();
    if (status === 'PAID') timestamps.paidAt = new Date();
    if (status === 'CANCELLED') timestamps.cancelledAt = new Date();

    const updated = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: status as OrderStatus,
          estimatedTime,
          cancelReason,
          ...timestamps,
          // If paid or cancelled, free up the table
          ...(status === 'PAID' || status === 'CANCELLED'
            ? {}
            : {}),
        },
        include: {
          items: true,
          table: { select: { number: true, name: true } },
        },
      });

      // Free table if order completed
      if ((status === 'PAID' || status === 'CANCELLED') && order.tableId) {
        const otherActiveOrders = await tx.order.count({
          where: {
            tableId: order.tableId,
            status: { in: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'DELIVERED'] },
            id: { not: orderId },
          },
        });

        if (otherActiveOrders === 0) {
          await tx.table.update({
            where: { id: order.tableId },
            data: { status: 'AVAILABLE' },
          });
        }

        // Create/update payment record
        if (status === 'PAID') {
          await tx.payment.upsert({
            where: { orderId },
            create: {
              orderId,
              amount: order.total,
              method: order.paymentMethod,
              status: 'PAID',
              paidAt: new Date(),
            },
            update: { status: 'PAID', paidAt: new Date() },
          });

          await tx.order.update({
            where: { id: orderId },
            data: { paymentStatus: 'PAID' },
          });
        }
      }

      return updatedOrder;
    });

    // Real-time notification
    const io = getSocketServer();
    io.to(`restaurant:${order.restaurantId}`).emit('order_updated', {
      orderId,
      status,
      order: updated,
    });

    // Notify customer's session too
    io.to(`order:${orderId}`).emit('order_status_changed', { status, estimatedTime });

    // SMS to customer on key statuses
    if (order.customerPhone && ['CONFIRMED', 'READY'].includes(status)) {
      const messages: Record<string, string> = {
        CONFIRMED: `Commande ${order.orderNumber} confirmée! Temps estimé: ${estimatedTime || '?'} min.`,
        READY: `Commande ${order.orderNumber} prête! Votre plat arrive.`,
      };
      smsService.sendOrderUpdate(order.customerPhone, messages[status]).catch(() => {});
    }

    sendSuccess(res, updated, `Order status updated to ${status}`);
  } catch (err) {
    next(err);
  }
};

// ── Get Live Orders (for kitchen display) ─────────────────────────────────────

export const getLiveOrders = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;

    const orders = await prisma.order.findMany({
      where: {
        restaurantId,
        status: { in: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY'] },
      },
      include: {
        items: { include: { menuItem: { select: { name: true, prepTime: true } } } },
        table: { select: { number: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    sendSuccess(res, orders);
  } catch (err) {
    next(err);
  }
};
