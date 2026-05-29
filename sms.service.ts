import { config } from '../config';
import { logger } from '../utils/logger';

// Twilio client type (optional dependency)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TwilioClient = any;
let twilioClient: TwilioClient = null;

const getClient = (): TwilioClient => {
  if (!twilioClient && config.twilio.accountSid && config.twilio.authToken) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const twilio = require('twilio') as (sid: string, token: string) => TwilioClient;
    twilioClient = twilio(config.twilio.accountSid, config.twilio.authToken);
  }
  return twilioClient;
};

export const smsService = {
  sendOtp: async (phone: string, otp: string): Promise<void> => {
    const client = getClient();

    if (!client) {
      // Dev mode: log OTP instead of sending
      logger.warn(`[DEV] SMS OTP for ${phone}: ${otp}`);
      return;
    }

    try {
      await client.messages.create({
        body: `ODEX - Votre code de vérification est: ${otp}. Valide ${config.otp.expiresMinutes} minutes. Ne partagez jamais ce code.`,
        from: config.twilio.phoneNumber,
        to: phone,
      });
      logger.info(`SMS OTP sent to ${phone}`);
    } catch (error) {
      logger.error('Failed to send SMS:', error);
      throw new Error('Failed to send SMS');
    }
  },

  sendOrderUpdate: async (phone: string, message: string): Promise<void> => {
    const client = getClient();
    if (!client) {
      logger.warn(`[DEV] SMS to ${phone}: ${message}`);
      return;
    }

    try {
      await client.messages.create({
        body: `ODEX - ${message}`,
        from: config.twilio.phoneNumber,
        to: phone,
      });
    } catch (error) {
      logger.error('Failed to send order SMS:', error);
      // Don't throw — SMS notification failure shouldn't break order flow
    }
  },

  // Normalize phone number to E.164 format
  normalizePhone: (phone: string): string => {
    // Remove all non-digit chars except leading +
    let normalized = phone.replace(/[^\d+]/g, '');
    // Add Senegal country code if no country code present
    if (!normalized.startsWith('+')) {
      if (normalized.startsWith('0')) {
        normalized = normalized.slice(1);
      }
      normalized = `+221${normalized}`;
    }
    return normalized;
  },
};
