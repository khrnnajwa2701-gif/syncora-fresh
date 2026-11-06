import { settings } from '../config/settings.js';

// Mode mock tidak mengirim email sungguhan. Isinya dipakai oleh tes otomatis.
export const sentEmails = [];

export async function sendEmail({ to, subject, text, html }) {
  if (settings.email.mode === 'mock') {
    sentEmails.push({ to, subject, text, html });
    if (sentEmails.length > 50) sentEmails.shift();
    if (settings.nodeEnv === 'development') {
      console.log(`[EMAIL MOCK] Untuk ${to}: ${text}`);
    }
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.email.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: settings.email.from, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`Resend menolak email, HTTP ${response.status}`);
  }
}
