import nodemailer from 'nodemailer';
import { config } from '../config';
import { logger } from '../utils/logger';

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.secure,
  auth: {
    user: config.smtp.user,
    pass: config.smtp.pass,
  },
});

// ── HTML Email Templates ──────────────────────────────────────────────────────

const baseTemplate = (content: string) => `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Tahoma, sans-serif; background: #f5f5f0; color: #1a1a1a; }
    .container { max-width: 560px; margin: 40px auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,0.08); }
    .header { background: linear-gradient(135deg, #1a472a 0%, #2d6a4f 100%); padding: 32px; text-align: center; }
    .header h1 { color: white; font-size: 28px; letter-spacing: 2px; }
    .header span { color: #95d5b2; font-size: 13px; letter-spacing: 1px; }
    .body { padding: 40px 32px; }
    .body h2 { font-size: 22px; margin-bottom: 12px; color: #1a1a1a; }
    .body p { color: #555; line-height: 1.7; margin-bottom: 16px; }
    .otp-box { background: #f0fdf4; border: 2px dashed #2d6a4f; border-radius: 12px; padding: 24px; text-align: center; margin: 24px 0; }
    .otp-code { font-size: 42px; font-weight: 700; letter-spacing: 8px; color: #1a472a; font-family: monospace; }
    .otp-note { font-size: 13px; color: #777; margin-top: 8px; }
    .btn { display: inline-block; background: #1a472a; color: white !important; padding: 14px 32px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px; margin: 16px 0; }
    .footer { background: #f5f5f0; padding: 24px 32px; text-align: center; font-size: 12px; color: #999; }
    .footer a { color: #2d6a4f; text-decoration: none; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>ODEX</h1>
      <span>Commande Digitale · Sénégal</span>
    </div>
    <div class="body">
      ${content}
    </div>
    <div class="footer">
      <p>© 2025 ODEX. Tous droits réservés.</p>
      <p><a href="${config.urls.frontend}">odex.click</a></p>
    </div>
  </div>
</body>
</html>
`;

const otpTemplate = (otp: string, purpose: string, expiryMinutes: number) =>
  baseTemplate(`
    <h2>Code de vérification</h2>
    <p>${purpose}</p>
    <div class="otp-box">
      <div class="otp-code">${otp}</div>
      <div class="otp-note">Expire dans ${expiryMinutes} minutes</div>
    </div>
    <p style="font-size: 13px; color: #999;">Si vous n'avez pas demandé ce code, ignorez cet email.</p>
  `);

const welcomeTemplate = (firstName: string) =>
  baseTemplate(`
    <h2>Bienvenue, ${firstName}! 🎉</h2>
    <p>Votre compte ODEX a été créé avec succès. Vous pouvez maintenant inscrire votre restaurant et commencer à recevoir des commandes digitales.</p>
    <p>Avec ODEX vous pouvez :</p>
    <ul style="margin: 16px 0 16px 20px; color: #555; line-height: 2;">
      <li>Créer votre menu digital</li>
      <li>Générer des QR codes pour vos tables</li>
      <li>Recevoir et gérer les commandes en temps réel</li>
      <li>Suivre vos revenus et analyses</li>
    </ul>
    <a href="${config.urls.frontend}/dashboard" class="btn">Accéder au tableau de bord</a>
  `);

// ── Send Functions ────────────────────────────────────────────────────────────

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
}

const sendEmail = async (options: SendEmailOptions): Promise<void> => {
  try {
    await transporter.sendMail({
      from: config.smtp.from,
      ...options,
    });
    logger.info(`Email sent to ${options.to}: ${options.subject}`);
  } catch (error) {
    logger.error('Failed to send email:', error);
    throw new Error('Failed to send email');
  }
};

export const emailService = {
  sendOtp: async (email: string, otp: string, type: string): Promise<void> => {
    const purposes: Record<string, string> = {
      EMAIL_VERIFICATION: 'Utilisez ce code pour vérifier votre adresse email.',
      PASSWORD_RESET: 'Utilisez ce code pour réinitialiser votre mot de passe.',
      LOGIN: 'Utilisez ce code pour vous connecter.',
    };
    await sendEmail({
      to: email,
      subject: 'ODEX - Votre code de vérification',
      html: otpTemplate(otp, purposes[type] || 'Code de vérification.', config.otp.expiresMinutes),
    });
  },

  sendWelcome: async (email: string, firstName: string): Promise<void> => {
    await sendEmail({
      to: email,
      subject: 'Bienvenue sur ODEX! 🎉',
      html: welcomeTemplate(firstName),
    });
  },

  sendOrderConfirmation: async (
    email: string,
    orderNumber: string,
    restaurantName: string
  ): Promise<void> => {
    await sendEmail({
      to: email,
      subject: `ODEX - Commande ${orderNumber} confirmée`,
      html: baseTemplate(`
        <h2>Commande confirmée ✅</h2>
        <p>Votre commande <strong>${orderNumber}</strong> chez <strong>${restaurantName}</strong> a été confirmée.</p>
        <p>La cuisine prépare votre repas. Vous serez servi très bientôt!</p>
      `),
    });
  },
};
