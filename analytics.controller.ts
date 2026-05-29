import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { sendSuccess } from '../utils/response';

export const getAnalytics = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const { period = '7d' } = req.query;

    const days = period === '30d' ? 30 : period === '90d' ? 90 : 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    startDate.setHours(0, 0, 0, 0);

    const [orders, topItems, revenueByDay] = await Promise.all([
      // Overall stats
      prisma.order.aggregate({
        where: { restaurantId, createdAt: { gte: startDate } },
        _count: true,
        _sum: { total: true },
        _avg: { total: true },
      }),

      // Top selling items
      prisma.orderItem.groupBy({
        by: ['menuItemId', 'name'],
        where: { order: { restaurantId, createdAt: { gte: startDate } } },
        _sum: { quantity: true },
        _count: true,
        orderBy: { _sum: { quantity: 'desc' } },
        take: 10,
      }),

      // Revenue by day
      prisma.$queryRaw<Array<{ date: string; revenue: number; orders: number }>>`
        SELECT
          DATE(created_at) as date,
          COALESCE(SUM(total), 0)::int as revenue,
          COUNT(*)::int as orders
        FROM orders
        WHERE restaurant_id = ${restaurantId}
          AND created_at >= ${startDate}
          AND payment_status = 'PAID'
        GROUP BY DATE(created_at)
        ORDER BY date ASC
      `,
    ]);

    // Order status breakdown
    const statusBreakdown = await prisma.order.groupBy({
      by: ['status'],
      where: { restaurantId, createdAt: { gte: startDate } },
      _count: true,
    });

    sendSuccess(res, {
      summary: {
        totalOrders: orders._count,
        totalRevenue: orders._sum.total || 0,
        avgOrderValue: Math.round(orders._avg.total || 0),
        period: `${days} days`,
      },
      topItems,
      revenueByDay,
      statusBreakdown: statusBreakdown.reduce(
        (acc: Record<string, number>, s: { status: string; _count: number }) => ({ ...acc, [s.status]: s._count }),
        {} as Record<string, number>
      ),
    });
  } catch (err) {
    next(err);
  }
};
