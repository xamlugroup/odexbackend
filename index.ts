import dotenv from 'dotenv';
dotenv.config();

const required = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
};

const optional = (key: string, fallback: string): string =>
  process.env[key] || fallback;

export const config = {
  env: optional('NODE_ENV', 'development'),
  port: parseInt(optional('PORT', '3000')),
  apiPrefix: optional('API_PREFIX', '/api/v1'),
  isProd: optional('NODE_ENV', 'development') === 'production',

  db: {
    url: required('DATABASE_URL'),
  },

  jwt: {
    secret: required('JWT_SECRET'),
    refreshSecret: required('JWT_REFRESH_SECRET'),
    accessExpires: optional('JWT_ACCESS_EXPIRES', '15m'),
    refreshExpires: optional('JWT_REFRESH_EXPIRES', '7d'),
  },

  otp: {
    expiresMinutes: parseInt(optional('OTP_EXPIRES_MINUTES', '10')),
    length: parseInt(optional('OTP_LENGTH', '6')),
  },

  smtp: {
    host: optional('SMTP_HOST', 'smtp.gmail.com'),
    port: parseInt(optional('SMTP_PORT', '587')),
    secure: optional('SMTP_SECURE', 'false') === 'true',
    user: required('SMTP_USER'),
    pass: required('SMTP_PASS'),
    from: optional('EMAIL_FROM', 'ODEX <noreply@odex.click>'),
  },

  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    phoneNumber: process.env.TWILIO_PHONE_NUMBER || '',
  },

  urls: {
    frontend: optional('FRONTEND_URL', 'https://www.odex.click'),
    qrBase: optional('QR_BASE_URL', 'https://www.odex.click/order'),
  },

  rateLimit: {
    windowMs: parseInt(optional('RATE_LIMIT_WINDOW_MS', '900000')),
    max: parseInt(optional('RATE_LIMIT_MAX_REQUESTS', '100')),
    otpMax: parseInt(optional('OTP_RATE_LIMIT_MAX', '5')),
  },
};
