import { Router } from 'express';
import {
  registerWithEmail,
  registerWithPhone,
  verifyEmailOtp,
  verifyPhoneOtp,
  loginWithEmail,
  loginWithPhone,
  requestEmailOtp,
  forgotPassword,
  resetPassword,
  refreshToken,
  logout,
  getMe,
} from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { otpLimiter, authLimiter } from '../middleware/rateLimit.middleware';
import {
  registerEmailSchema,
  registerPhoneSchema,
  loginEmailSchema,
  loginPhoneSchema,
  verifyEmailOtpSchema,
  verifyPhoneOtpSchema,
  refreshTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../validators/auth.validator';
import { z } from 'zod';

const router = Router();

// Register
router.post('/register/email', authLimiter, validate(registerEmailSchema), registerWithEmail);
router.post('/register/phone', authLimiter, validate(registerPhoneSchema), registerWithPhone);

// Verify OTP
router.post('/verify/email', otpLimiter, validate(verifyEmailOtpSchema), verifyEmailOtp);
router.post('/verify/phone', otpLimiter, validate(verifyPhoneOtpSchema), verifyPhoneOtp);

// Login
router.post('/login/email', authLimiter, validate(loginEmailSchema), loginWithEmail);
router.post('/login/phone', authLimiter, validate(loginPhoneSchema), loginWithPhone);
router.post(
  '/login/email/otp',
  otpLimiter,
  validate(z.object({ email: z.string().email() })),
  requestEmailOtp
);

// Password
router.post('/forgot-password', otpLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', validate(resetPasswordSchema), resetPassword);

// Tokens
router.post('/refresh', validate(refreshTokenSchema), refreshToken);
router.post('/logout', logout);

// Me
router.get('/me', authenticate, getMe);

export default router;
