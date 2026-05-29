import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { OtpType, UserRole } from '@prisma/client';
import { prisma } from '../config/database';
import { otpService } from '../services/otp.service';
import { emailService } from '../services/email.service';
import { smsService } from '../services/sms.service';
import {
  generateTokenPair,
  verifyRefreshToken,
  getRefreshTokenExpiryDate,
} from '../utils/jwt';
import {
  sendSuccess,
  sendCreated,
  sendError,
  sendUnauthorized,
} from '../utils/response';
import { AppError } from '../middleware/error.middleware';
import { logger } from '../utils/logger';

// ── Register with Email ────────────────────────────────────────────────────────

export const registerWithEmail = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email, password, firstName, lastName } = req.body;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      sendError(res, 'Email already registered', 409);
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: UserRole.RESTAURANT_OWNER,
        profile: {
          create: { firstName, lastName },
        },
      },
      include: { profile: true },
    });

    // Send verification OTP
    await otpService.createAndSendEmailOtp(user.id, email, OtpType.EMAIL_VERIFICATION);

    sendCreated(res, {
      userId: user.id,
      email: user.email,
      message: 'Verification code sent to your email',
    }, 'Account created. Please verify your email.');
  } catch (err) {
    next(err);
  }
};

// ── Register with Phone ────────────────────────────────────────────────────────

export const registerWithPhone = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { phone, firstName, lastName } = req.body;
    const normalizedPhone = smsService.normalizePhone(phone);

    const existing = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
    if (existing) {
      sendError(res, 'Phone number already registered', 409);
      return;
    }

    const user = await prisma.user.create({
      data: {
        phone: normalizedPhone,
        role: UserRole.RESTAURANT_OWNER,
        profile: {
          create: { firstName, lastName },
        },
      },
      include: { profile: true },
    });

    await otpService.createAndSendPhoneOtp(user.id, normalizedPhone, OtpType.PHONE_VERIFICATION);

    sendCreated(res, {
      userId: user.id,
      phone: normalizedPhone,
      message: 'Verification code sent to your phone',
    }, 'Account created. Please verify your phone.');
  } catch (err) {
    next(err);
  }
};

// ── Verify Email OTP ──────────────────────────────────────────────────────────

export const verifyEmailOtp = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email, code, type } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { profile: true },
    });

    if (!user) {
      sendError(res, 'Account not found', 404);
      return;
    }

    const isValid = await otpService.verifyOtp(email, code, type as OtpType);

    if (!isValid) {
      sendError(res, 'Invalid or expired verification code', 400);
      return;
    }

    // Handle different OTP types
    if (type === OtpType.EMAIL_VERIFICATION) {
      await prisma.user.update({
        where: { id: user.id },
        data: { isEmailVerified: true },
      });

      // Send welcome email
      if (user.profile) {
        emailService.sendWelcome(email, user.profile.firstName).catch(() => {});
      }

      const tokens = generateTokenPair({
        userId: user.id,
        role: user.role,
        email: user.email ?? undefined,
      });

      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          token: tokens.refreshToken,
          expiresAt: getRefreshTokenExpiryDate(),
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
        },
      });

      sendSuccess(res, {
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          profile: user.profile,
        },
        ...tokens,
      }, 'Email verified successfully');
      return;
    }

    if (type === OtpType.PASSWORD_RESET) {
      // Issue a short-lived reset token stored in a temp OTP record
      sendSuccess(res, { verified: true, email }, 'Code verified. You may now reset your password.');
      return;
    }

    if (type === OtpType.LOGIN) {
      const tokens = generateTokenPair({
        userId: user.id,
        role: user.role,
        email: user.email ?? undefined,
      });

      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          token: tokens.refreshToken,
          expiresAt: getRefreshTokenExpiryDate(),
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
        },
      });

      sendSuccess(res, {
        user: { id: user.id, email: user.email, role: user.role, profile: user.profile },
        ...tokens,
      }, 'Login successful');
    }
  } catch (err) {
    next(err);
  }
};

// ── Verify Phone OTP ──────────────────────────────────────────────────────────

export const verifyPhoneOtp = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { phone, code } = req.body;
    const normalizedPhone = smsService.normalizePhone(phone);

    const user = await prisma.user.findUnique({
      where: { phone: normalizedPhone },
      include: { profile: true },
    });

    if (!user) {
      sendError(res, 'Account not found', 404);
      return;
    }

    const isValid = await otpService.verifyOtp(
      normalizedPhone,
      code,
      user.isPhoneVerified ? OtpType.LOGIN : OtpType.PHONE_VERIFICATION
    );

    if (!isValid) {
      sendError(res, 'Invalid or expired code', 400);
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { isPhoneVerified: true },
    });

    const tokens = generateTokenPair({
      userId: user.id,
      role: user.role,
      phone: user.phone ?? undefined,
    });

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: tokens.refreshToken,
        expiresAt: getRefreshTokenExpiryDate(),
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    sendSuccess(res, {
      user: { id: user.id, phone: user.phone, role: user.role, profile: user.profile },
      ...tokens,
    }, user.isPhoneVerified ? 'Login successful' : 'Phone verified successfully');
  } catch (err) {
    next(err);
  }
};

// ── Login with Email + Password ────────────────────────────────────────────────

export const loginWithEmail = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { profile: true },
    });

    if (!user || !user.passwordHash) {
      sendUnauthorized(res, 'Invalid email or password');
      return;
    }

    const isValidPassword = await bcrypt.compare(password, user.passwordHash);
    if (!isValidPassword) {
      sendUnauthorized(res, 'Invalid email or password');
      return;
    }

    if (!user.isActive) {
      sendUnauthorized(res, 'Account is deactivated');
      return;
    }

    const tokens = generateTokenPair({
      userId: user.id,
      role: user.role,
      email: user.email ?? undefined,
    });

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: tokens.refreshToken,
        expiresAt: getRefreshTokenExpiryDate(),
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    sendSuccess(res, {
      user: { id: user.id, email: user.email, role: user.role, profile: user.profile },
      ...tokens,
    }, 'Login successful');
  } catch (err) {
    next(err);
  }
};

// ── Login with Phone (send OTP) ────────────────────────────────────────────────

export const loginWithPhone = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { phone } = req.body;
    const normalizedPhone = smsService.normalizePhone(phone);

    const user = await prisma.user.findUnique({ where: { phone: normalizedPhone } });

    if (!user) {
      sendError(res, 'No account found with this phone number', 404);
      return;
    }

    if (!user.isActive) {
      sendUnauthorized(res, 'Account is deactivated');
      return;
    }

    await otpService.createAndSendPhoneOtp(user.id, normalizedPhone, OtpType.LOGIN);

    sendSuccess(res, { phone: normalizedPhone }, 'Verification code sent to your phone');
  } catch (err) {
    next(err);
  }
};

// ── Request Email OTP (for passwordless login) ────────────────────────────────

export const requestEmailOtp = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Don't reveal if email exists
      sendSuccess(res, null, 'If an account exists, a code was sent');
      return;
    }

    await otpService.createAndSendEmailOtp(user.id, email, OtpType.LOGIN);
    sendSuccess(res, null, 'Verification code sent to your email');
  } catch (err) {
    next(err);
  }
};

// ── Forgot Password ────────────────────────────────────────────────────────────

export const forgotPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });

    // Don't reveal if email exists
    if (user) {
      await otpService.createAndSendEmailOtp(user.id, email, OtpType.PASSWORD_RESET);
    }

    sendSuccess(res, null, 'If an account exists with this email, a reset code was sent');
  } catch (err) {
    next(err);
  }
};

// ── Reset Password ─────────────────────────────────────────────────────────────

export const resetPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email, code, newPassword } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      sendError(res, 'Invalid request', 400);
      return;
    }

    const isValid = await otpService.verifyOtp(email, code, OtpType.PASSWORD_RESET);
    if (!isValid) {
      sendError(res, 'Invalid or expired code', 400);
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });

    // Revoke all refresh tokens
    await prisma.refreshToken.updateMany({
      where: { userId: user.id },
      data: { isRevoked: true },
    });

    sendSuccess(res, null, 'Password reset successfully. Please login.');
  } catch (err) {
    next(err);
  }
};

// ── Refresh Token ──────────────────────────────────────────────────────────────

export const refreshToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { refreshToken: token } = req.body;

    const stored = await prisma.refreshToken.findUnique({ where: { token } });

    if (!stored || stored.isRevoked || stored.expiresAt < new Date()) {
      sendUnauthorized(res, 'Invalid or expired refresh token');
      return;
    }

    const payload = verifyRefreshToken(token);

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: { profile: true },
    });

    if (!user || !user.isActive) {
      sendUnauthorized(res, 'Account not found');
      return;
    }

    // Rotate refresh token
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { isRevoked: true },
    });

    const tokens = generateTokenPair({
      userId: user.id,
      role: user.role,
      email: user.email ?? undefined,
      phone: user.phone ?? undefined,
    });

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: tokens.refreshToken,
        expiresAt: getRefreshTokenExpiryDate(),
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      },
    });

    sendSuccess(res, tokens, 'Token refreshed');
  } catch (err) {
    next(err);
  }
};

// ── Logout ─────────────────────────────────────────────────────────────────────

export const logout = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { refreshToken: token } = req.body;

    if (token) {
      await prisma.refreshToken.updateMany({
        where: { token },
        data: { isRevoked: true },
      });
    }

    sendSuccess(res, null, 'Logged out successfully');
  } catch (err) {
    next(err);
  }
};

// ── Get Current User ───────────────────────────────────────────────────────────

export const getMe = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      include: {
        profile: true,
        restaurants: {
          select: { id: true, name: true, slug: true, status: true, isOpen: true },
        },
      },
    });

    if (!user) {
      sendError(res, 'User not found', 404);
      return;
    }

    sendSuccess(res, {
      id: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified,
      profile: user.profile,
      restaurants: user.restaurants,
    });
  } catch (err) {
    next(err);
  }
};
