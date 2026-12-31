import { Redis } from '@upstash/redis';
import { PrevSnapshot } from '../utils/formatter';
import { logger } from '../utils/logger';
import { Snapshot, priorDates, vnDate } from './snapshot';

const TTL_SECONDS = 14 * 24 * 3600;
const LOOKBACK_DAYS = 7;
const READ_TIMEOUT_MS = 1_500;
const WRITE_TIMEOUT_MS = 2_000;

function getClient(): Redis | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? new Redis({ url, token, retry: { retries: 1 } }) : null;
}

const parse = (v: unknown): Snapshot | null => {
  if (v == null) return null;
  if (typeof v === 'string') return JSON.parse(v) as Snapshot;
  return v as Snapshot;
};

// Merges into today's snapshot so a partial scrape never erases keys saved earlier the same day.
export async function saveSnapshot(snap: Snapshot, now: Date = new Date()): Promise<void> {
  const redis = getClient();
  if (!redis) return;
  const key = `snap:${vnDate(now)}`;
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      (async () => {
        const old = parse(await redis.get(key)) ?? {};
        await redis.set(key, JSON.stringify({ ...old, ...snap }), { ex: TTL_SECONDS });
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), WRITE_TIMEOUT_MS);
      }),
    ]);
  } catch (e) {
    logger.warn(`Snapshot save failed: ${(e as Error).message}`);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function loadPrevious(now: Date = new Date()): Promise<PrevSnapshot | null> {
  const redis = getClient();
  if (!redis) return null;
  const dates = priorDates(vnDate(now), LOOKBACK_DAYS);
  let timer: NodeJS.Timeout | undefined;
  try {
    const values = await Promise.race([
      redis.mget(...dates.map((d) => `snap:${d}`)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), READ_TIMEOUT_MS);
      }),
    ]);
    const i = (values as unknown[]).findIndex((v) => v != null);
    if (i < 0) return null;
    const snapshot = parse((values as unknown[])[i]);
    return snapshot ? { date: dates[i], isYesterday: i === 0, snapshot } : null;
  } catch (e) {
    logger.warn(`Snapshot load failed: ${(e as Error).message}`);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Vercel may deliver the same cron event more than once (and Hobby fires anywhere within the hour),
// so the daily send is claimed atomically per VN date. Fails open: if Redis is missing or down we send.
export async function claimDailySend(now: Date = new Date()): Promise<boolean> {
  const redis = getClient();
  if (!redis) return true;
  let timer: NodeJS.Timeout | undefined;
  try {
    const res = await Promise.race([
      redis.set(`sent:${vnDate(now)}`, '1', { nx: true, ex: 2 * 24 * 3600 }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), READ_TIMEOUT_MS);
      }),
    ]);
    return res !== null;
  } catch (e) {
    logger.warn(`Daily claim failed, sending anyway: ${(e as Error).message}`);
    return true;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function releaseDailySend(now: Date = new Date()): Promise<void> {
  const redis = getClient();
  if (!redis) return;
  try {
    await redis.del(`sent:${vnDate(now)}`);
  } catch (e) {
    logger.warn(`Daily release failed: ${(e as Error).message}`);
  }
}
