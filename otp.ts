import crypto from 'crypto';
import { config } from '../config';

export const generateOtp = (): string => {
  const length = config.otp.length;
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length) - 1;
  return Math.floor(min + crypto.randomInt(max - min + 1)).toString();
};

export const getOtpExpiry = (): Date => {
  return new Date(Date.now() + config.otp.expiresMinutes * 60 * 1000);
};

export const isOtpExpired = (expiresAt: Date): boolean => {
  return new Date() > expiresAt;
};

export const isOtpAttemptsExceeded = (attempts: number, max = 5): boolean => {
  return attempts >= max;
};
