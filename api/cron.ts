import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sendDailyNotification } from '../src/bot/telegram';

// Vercel cron runs in UTC: "0 2 * * *" = 09:00 Vietnam time (UTC+7).
// Auth: if CRON_SECRET is set, Vercel sends it as a Bearer token and we require it.
// If it is not set, Vercel sends no Authorization header, so fall back to the cron user agent.
function isAuthorized(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (secret) return req.headers.authorization === `Bearer ${secret}`;
  return String(req.headers['user-agent'] ?? '').startsWith('vercel-cron/');
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!isAuthorized(req)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const result = await sendDailyNotification();
    res.status(200).json({ ok: true, result });
  } catch (error) {
    console.error('Cron error:', error);
    res.status(500).json({ error: String(error) });
  }
}
