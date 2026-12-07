import { Redis } from '@upstash/redis';
import { PrevSnapshot } from '../utils/formatter';
import { logger } from '../utils/logger';
import { Snapshot, priorDates, vnDate } from './snapshot';

const TTL_SECONDS = 14 * 24 * 3600;
const LOOKBACK_DAYS = 7;
const READ_TIMEOUT_MS = 1_500;

function getClient(): Redis | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? new Redis({ url, token }) : null;
}

const parse = (v: unknown): Snapshot | null => {
  if (v == null) return null;
  if (typeof v === 'string') return JSON.parse(v) as Snapshot;
  return v as Snapshot;
};

export async function saveSnapshot(snap: Snapshot, now: Date = new Date()): Promise<void> {
  try {
    const redis = getClient();
    if (!redis) return;
    await redis.set(`snap:${vnDate(now)}`, JSON.stringify(snap), { ex: TTL_SECONDS });
  } catch (e) {
    logger.warn(`Snapshot save failed: ${(e as Error).message}`);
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
