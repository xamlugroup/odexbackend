import { OtpType } from '@prisma/client';
import { prisma } from '../config/database';
import { emailService } from './email.service';
import { smsService } from './sms.service';
import { generateOtp, getOtpExpiry, isOtpExpired, isOtpAttemptsExceeded } from '../utils/otp';
import { logger } from '../utils/logger';

export const otpService = {
  createAndSendEmailOtp: async (
    userId: string | null,
    email: string,
    type: OtpType
  ): Promise<void> => {
    // Invalidate old OTPs of same type for this target
    await prisma.otp.updateMany({
      where: { target: email, type, isUsed: false },
      data: { isUsed: true },
    });

    const code = generateOtp();
    const expiresAt = getOtpExpiry();

    await prisma.otp.create({
      data: {
        userId,
        target: email,
        code,
        type,
        expiresAt,
      },
    });

    await emailService.sendOtp(email, code, type);
    logger.info(`Email OTP [${type}] sent to ${email}`);
  },

  createAndSendPhoneOtp: async (
    userId: string | null,
    phone: string,
    type: OtpType
  ): Promise<void> => {
    const normalizedPhone = smsService.normalizePhone(phone);

    await prisma.otp.updateMany({
      where: { target: normalizedPhone, type, isUsed: false },
      data: { isUsed: true },
    });

    const code = generateOtp();
    const expiresAt = getOtpExpiry();

    await prisma.otp.create({
      data: {
        userId,
        target: normalizedPhone,
        code,
        type,
        expiresAt,
      },
    });

    await smsService.sendOtp(normalizedPhone, code);
    logger.info(`Phone OTP [${type}] sent to ${normalizedPhone}`);
  },

  verifyOtp: async (
    target: string,
    code: string,
    type: OtpType
  ): Promise<boolean> => {
    const otp = await prisma.otp.findFirst({
      where: {
        target,
        type,
        isUsed: false,
        code,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp) {
      // Increment attempts on most recent unused OTP
      const latest = await prisma.otp.findFirst({
        where: { target, type, isUsed: false },
        orderBy: { createdAt: 'desc' },
      });
      if (latest) {
        await prisma.otp.update({
          where: { id: latest.id },
          data: { attempts: { increment: 1 } },
        });
      }
      return false;
    }

    if (isOtpExpired(otp.expiresAt)) {
      await prisma.otp.update({
        where: { id: otp.id },
        data: { isUsed: true },
      });
      return false;
    }

    if (isOtpAttemptsExceeded(otp.attempts)) {
      return false;
    }

    // Mark as used
    await prisma.otp.update({
      where: { id: otp.id },
      data: { isUsed: true },
    });

    return true;
  },
};
