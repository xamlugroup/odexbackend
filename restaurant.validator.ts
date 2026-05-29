import { z } from 'zod';

// ── Restaurant ────────────────────────────────────────────────────────────────

export const createRestaurantSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  address: z.string().max(200).optional(),
  city: z.string().max(100).default('Dakar'),
});

export const updateRestaurantSchema = createRestaurantSchema.partial().extend({
  isOpen: z.boolean().optional(),
  openingHours: z.record(z.object({
    open: z.string(),
    close: z.string(),
    closed: z.boolean().optional(),
  })).optional(),
});

// ── Tables ────────────────────────────────────────────────────────────────────

export const createTableSchema = z.object({
  number: z.string().min(1).max(20),
  name: z.string().max(50).optional(),
  capacity: z.number().int().min(1).max(50).default(4),
});

export const updateTableSchema = createTableSchema.partial().extend({
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'INACTIVE']).optional(),
  isActive: z.boolean().optional(),
});

// ── Menu Categories ────────────────────────────────────────────────────────────

export const createCategorySchema = z.object({
  name: z.string().min(1).max(100),
  nameWolof: z.string().max(100).optional(),
  description: z.string().max(300).optional(),
  sortOrder: z.number().int().default(0),
});

export const updateCategorySchema = createCategorySchema.partial().extend({
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

// ── Menu Items ────────────────────────────────────────────────────────────────

export const createMenuItemSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().min(1).max(100),
  nameWolof: z.string().max(100).optional(),
  description: z.string().max(500).optional(),
  price: z.number().int().min(1, 'Price must be positive'),
  isPopular: z.boolean().default(false),
  isSpicy: z.boolean().default(false),
  isVegan: z.boolean().default(false),
  allergens: z.array(z.string()).default([]),
  prepTime: z.number().int().min(1).max(120).optional(),
  sortOrder: z.number().int().default(0),
});

export const updateMenuItemSchema = createMenuItemSchema.partial().extend({
  status: z.enum(['AVAILABLE', 'UNAVAILABLE', 'OUT_OF_STOCK']).optional(),
});

// ── Orders ─────────────────────────────────────────────────────────────────────

export const createOrderSchema = z.object({
  tableQrToken: z.string().min(1, 'Table QR token required'),
  restaurantId: z.string().uuid(),
  customerName: z.string().max(100).optional(),
  customerPhone: z.string().optional(),
  items: z.array(z.object({
    menuItemId: z.string().uuid(),
    quantity: z.number().int().min(1).max(99),
    notes: z.string().max(200).optional(),
  })).min(1, 'Order must have at least one item'),
  notes: z.string().max(500).optional(),
  paymentMethod: z.enum(['CASH', 'ONLINE', 'WAVE', 'ORANGE_MONEY']).default('CASH'),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'PREPARING', 'READY', 'DELIVERED', 'CANCELLED', 'PAID']),
  estimatedTime: z.number().int().min(1).max(180).optional(),
  cancelReason: z.string().max(300).optional(),
});

// ── Staff ──────────────────────────────────────────────────────────────────────

export const addStaffSchema = z.object({
  email: z.string().email().optional(),
  phone: z.string().optional(),
  role: z.enum(['MANAGER', 'WAITER', 'CASHIER', 'KITCHEN']).default('WAITER'),
  firstName: z.string().min(1).max(50),
  lastName: z.string().min(1).max(50),
}).refine((d: { email?: string; phone?: string }) => d.email || d.phone, {
  message: 'Either email or phone is required',
});

// ── Pagination ─────────────────────────────────────────────────────────────────

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
});
