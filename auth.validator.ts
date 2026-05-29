import { z } from 'zod';

const phoneRegex = /^(\+?221)?[76][0-9]{7}$/; // Senegal phone format

export const registerEmailSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain uppercase letter')
    .regex(/[0-9]/, 'Must contain a number'),
  firstName: z.string().min(1).max(50),
  lastName: z.string().min(1).max(50),
});

export const registerPhoneSchema = z.object({
  phone: z.string().regex(phoneRegex, 'Invalid Senegalese phone number'),
  firstName: z.string().min(1).max(50),
  lastName: z.string().min(1).max(50),
});

export const loginEmailSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, 'Password is required'),
});

export const loginPhoneSchema = z.object({
  phone: z.string().min(6, 'Phone number is required'),
});

export const verifyEmailOtpSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6, 'OTP must be 6 digits'),
  type: z.enum(['EMAIL_VERIFICATION', 'LOGIN', 'PASSWORD_RESET']),
});

export const verifyPhoneOtpSchema = z.object({
  phone: z.string().min(6),
  code: z.string().length(6, 'OTP must be 6 digits'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6),
  newPassword: z
    .string()
    .min(8)
    .regex(/[A-Z]/)
    .regex(/[0-9]/),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8)
    .regex(/[A-Z]/)
    .regex(/[0-9]/),
});
