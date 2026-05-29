import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';
import { prisma } from '../config/database';
import { sendSuccess, sendCreated, sendError, sendNotFound } from '../utils/response';
import { smsService } from '../services/sms.service';

// ── Add Staff Member ───────────────────────────────────────────────────────────

export const addStaffMember = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;
    const { email, phone, role, firstName, lastName } = req.body;

    // Check restaurant exists
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
    });
    if (!restaurant) { sendNotFound(res, 'Restaurant not found'); return; }

    const normalizedPhone = phone ? smsService.normalizePhone(phone) : undefined;

    // Find or create user account
    let user = await prisma.user.findFirst({
      where: email ? { email } : { phone: normalizedPhone },
    });

    if (!user) {
      // Create new user account for staff
      const tempPassword = Math.random().toString(36).slice(-10);
      const passwordHash = await bcrypt.hash(tempPassword, 12);

      user = await prisma.user.create({
        data: {
          email,
          phone: normalizedPhone,
          passwordHash,
          role: UserRole.STAFF,
          isEmailVerified: false,
          profile: { create: { firstName, lastName } },
        },
      });
    }

    // Check not already staff at this restaurant
    const existingStaff = await prisma.staffMember.findFirst({
      where: { restaurantId, userId: user.id },
    });

    if (existingStaff) {
      if (!existingStaff.isActive) {
        const reactivated = await prisma.staffMember.update({
          where: { id: existingStaff.id },
          data: { isActive: true, role },
          include: { user: { include: { profile: true } } },
        });
        sendSuccess(res, reactivated, 'Staff member reactivated');
        return;
      }
      sendError(res, 'This person is already a staff member', 409);
      return;
    }

    const staff = await prisma.staffMember.create({
      data: { restaurantId, userId: user.id, role },
      include: { user: { include: { profile: true } } },
    });

    sendCreated(res, staff, 'Staff member added');
  } catch (err) {
    next(err);
  }
};

// ── Get Staff ──────────────────────────────────────────────────────────────────

export const getStaff = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { restaurantId } = req.params;

    const staff = await prisma.staffMember.findMany({
      where: { restaurantId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            phone: true,
            isActive: true,
            profile: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    sendSuccess(res, staff);
  } catch (err) {
    next(err);
  }
};

// ── Update Staff Role ──────────────────────────────────────────────────────────

export const updateStaffRole = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { staffId } = req.params;
    const { role } = req.body;

    const staff = await prisma.staffMember.update({
      where: { id: staffId },
      data: { role },
      include: { user: { include: { profile: true } } },
    });

    sendSuccess(res, staff, 'Staff role updated');
  } catch (err) {
    next(err);
  }
};

// ── Remove Staff ───────────────────────────────────────────────────────────────

export const removeStaff = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { staffId } = req.params;

    await prisma.staffMember.update({
      where: { id: staffId },
      data: { isActive: false },
    });

    sendSuccess(res, null, 'Staff member removed');
  } catch (err) {
    next(err);
  }
};
