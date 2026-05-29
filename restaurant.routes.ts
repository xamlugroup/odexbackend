import { Router } from 'express';
import {
  createRestaurant,
  getMyRestaurants,
  getRestaurant,
  getRestaurantBySlug,
  updateRestaurant,
  toggleRestaurantStatus,
  getDashboardStats,
} from '../controllers/restaurant.controller';
import {
  createTable,
  getTables,
  getTableByQrToken,
  updateTable,
  regenerateQrCode,
  deleteTable,
} from '../controllers/table.controller';
import {
  createCategory,
  getCategories,
  updateCategory,
  deleteCategory,
  createMenuItem,
  getMenuItems,
  getMenuItem,
  updateMenuItem,
  deleteMenuItem,
  toggleItemAvailability,
} from '../controllers/menu.controller';
import {
  createOrder,
  getOrders,
  getOrder,
  updateOrderStatus,
  getLiveOrders,
} from '../controllers/order.controller';
import {
  addStaffMember,
  getStaff,
  updateStaffRole,
  removeStaff,
} from '../controllers/staff.controller';
import { getAnalytics } from '../controllers/analytics.controller';
import { authenticate, authorize, authorizeRestaurantAccess } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createRestaurantSchema,
  updateRestaurantSchema,
  createTableSchema,
  updateTableSchema,
  createCategorySchema,
  updateCategorySchema,
  createMenuItemSchema,
  updateMenuItemSchema,
  createOrderSchema,
  updateOrderStatusSchema,
  addStaffSchema,
} from '../validators/restaurant.validator';
import { UserRole } from '@prisma/client';

const router = Router();

// ── Public Routes (no auth needed) ────────────────────────────────────────────

// Public menu - customer scans QR code
router.get('/scan/:slug/:qrToken', getTableByQrToken);
router.get('/menu/:slug', getRestaurantBySlug);

// Place order (customer - no account needed)
router.post('/orders', validate(createOrderSchema), createOrder);

// Track order status (customer)
router.get('/orders/:orderId/track', getOrder);

// ── Protected Routes ───────────────────────────────────────────────────────────

router.use(authenticate);

// My restaurants
router.get('/my', getMyRestaurants);
router.post('/', authorize(UserRole.RESTAURANT_OWNER, UserRole.SUPER_ADMIN), validate(createRestaurantSchema), createRestaurant);

// Restaurant-specific (must have access)
router.get('/:restaurantId', authorizeRestaurantAccess, getRestaurant);
router.put('/:restaurantId', authorizeRestaurantAccess, validate(updateRestaurantSchema), updateRestaurant);
router.patch('/:restaurantId/toggle-status', authorizeRestaurantAccess, toggleRestaurantStatus);
router.get('/:restaurantId/dashboard', authorizeRestaurantAccess, getDashboardStats);
router.get('/:restaurantId/analytics', authorizeRestaurantAccess, getAnalytics);

// Tables
router.post('/:restaurantId/tables', authorizeRestaurantAccess, validate(createTableSchema), createTable);
router.get('/:restaurantId/tables', authorizeRestaurantAccess, getTables);
router.put('/:restaurantId/tables/:tableId', authorizeRestaurantAccess, validate(updateTableSchema), updateTable);
router.post('/:restaurantId/tables/:tableId/regenerate-qr', authorizeRestaurantAccess, regenerateQrCode);
router.delete('/:restaurantId/tables/:tableId', authorizeRestaurantAccess, deleteTable);

// Menu Categories
router.post('/:restaurantId/categories', authorizeRestaurantAccess, validate(createCategorySchema), createCategory);
router.get('/:restaurantId/categories', authorizeRestaurantAccess, getCategories);
router.put('/:restaurantId/categories/:categoryId', authorizeRestaurantAccess, validate(updateCategorySchema), updateCategory);
router.delete('/:restaurantId/categories/:categoryId', authorizeRestaurantAccess, deleteCategory);

// Menu Items
router.post('/:restaurantId/items', authorizeRestaurantAccess, validate(createMenuItemSchema), createMenuItem);
router.get('/:restaurantId/items', authorizeRestaurantAccess, getMenuItems);
router.get('/:restaurantId/items/:itemId', authorizeRestaurantAccess, getMenuItem);
router.put('/:restaurantId/items/:itemId', authorizeRestaurantAccess, validate(updateMenuItemSchema), updateMenuItem);
router.delete('/:restaurantId/items/:itemId', authorizeRestaurantAccess, deleteMenuItem);
router.patch('/:restaurantId/items/:itemId/toggle', authorizeRestaurantAccess, toggleItemAvailability);

// Orders
router.get('/:restaurantId/orders/live', authorizeRestaurantAccess, getLiveOrders);
router.get('/:restaurantId/orders', authorizeRestaurantAccess, getOrders);
router.get('/:restaurantId/orders/:orderId', authorizeRestaurantAccess, getOrder);
router.patch('/:restaurantId/orders/:orderId/status', authorizeRestaurantAccess, validate(updateOrderStatusSchema), updateOrderStatus);

// Staff
router.post('/:restaurantId/staff', authorizeRestaurantAccess, authorize(UserRole.RESTAURANT_OWNER, UserRole.SUPER_ADMIN), validate(addStaffSchema), addStaffMember);
router.get('/:restaurantId/staff', authorizeRestaurantAccess, getStaff);
router.patch('/:restaurantId/staff/:staffId/role', authorizeRestaurantAccess, authorize(UserRole.RESTAURANT_OWNER, UserRole.SUPER_ADMIN), updateStaffRole);
router.delete('/:restaurantId/staff/:staffId', authorizeRestaurantAccess, authorize(UserRole.RESTAURANT_OWNER, UserRole.SUPER_ADMIN), removeStaff);

export default router;
