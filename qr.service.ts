import QRCode from 'qrcode';
import { config } from '../config';
import { logger } from '../utils/logger';

export const qrService = {
  generateTableQR: async (
    restaurantSlug: string,
    tableQrToken: string
  ): Promise<string> => {
    const url = `${config.urls.qrBase}/${restaurantSlug}/${tableQrToken}`;

    try {
      const qrDataUrl = await QRCode.toDataURL(url, {
        errorCorrectionLevel: 'M',
        type: 'image/png',
        margin: 2,
        width: 512,
        color: {
          dark: '#1a472a',
          light: '#FFFFFF',
        },
      });

      logger.info(`QR code generated for table token: ${tableQrToken}`);
      return qrDataUrl;
    } catch (error) {
      logger.error('Failed to generate QR code:', error);
      throw new Error('Failed to generate QR code');
    }
  },

  getTableUrl: (restaurantSlug: string, tableQrToken: string): string => {
    return `${config.urls.qrBase}/${restaurantSlug}/${tableQrToken}`;
  },
};
