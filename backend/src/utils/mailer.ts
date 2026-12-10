import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';

// Sends mail when SMTP_URL is set (any SMTP provider works, for example a Gmail app password or
// Brevo). Without it nothing is sent, and in development the message is printed to the console.
let transport: Transporter | null | undefined;

function getTransport() {
  if (transport === undefined) transport = env.SMTP_URL ? nodemailer.createTransport(env.SMTP_URL) : null;
  return transport;
}

export const mailConfigured = () => Boolean(env.SMTP_URL);

export async function sendMail(to: string, subject: string, text: string) {
  const t = getTransport();
  if (!t) {
    if (env.NODE_ENV === 'development') console.log(`[dev] Mail to ${to}: ${subject}\n${text}`);
    return false;
  }
  await t.sendMail({ from: env.MAIL_FROM, to, subject, text });
  return true;
}
