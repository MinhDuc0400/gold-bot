import { VNBrandPrice, WorldQuote } from '../types';
import { logger } from './logger';

// Sources quote either thousands of VND per cây (133.500) or full VND (133.500.000).
export const toVndPerCay = (n: number): number => (n < 1_000_000 ? n * 1_000 : n);

const MIN_CAY = 30_000_000;
const MAX_CAY = 500_000_000;
const MAX_SPREAD = 0.08; // (sell - buy) / buy
const MAX_WORLD_GAP = 0.3; // VN price vs world price (the SJC premium is normally under ~10%)
const MAX_BRAND_GAP = 0.1; // vs the median of the other brands
const MAX_WORLD_DEVIATION = 0.05;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function filterVNPrices(prices: VNBrandPrice[], worldCay?: number): VNBrandPrice[] {
  const reject = (p: VNBrandPrice, why: string) => logger.warn(`Dropped implausible ${p.brand} price (${why}): ${p.buyPrice}/${p.sellPrice}`);

  let kept = prices.filter((p) => {
    const inRange = [p.buyPrice, p.sellPrice].every((v) => Number.isFinite(v) && v >= MIN_CAY && v <= MAX_CAY);
    if (!inRange) return reject(p, 'out of range'), false;
    if (p.sellPrice < p.buyPrice) return reject(p, 'buy > sell'), false;
    if ((p.sellPrice - p.buyPrice) / p.buyPrice > MAX_SPREAD) return reject(p, 'spread too wide'), false;
    if (worldCay && Math.abs(p.sellPrice - worldCay) / worldCay > MAX_WORLD_GAP) return reject(p, 'far from world price'), false;
    return true;
  });

  if (kept.length >= 3) {
    const mid = median(kept.map((p) => p.sellPrice));
    kept = kept.filter((p) => {
      const ok = Math.abs(p.sellPrice - mid) / mid <= MAX_BRAND_GAP;
      if (!ok) reject(p, 'far from other brands');
      return ok;
    });
  }
  return kept;
}

// With 3+ sources, drop any quote more than 5% away from the median.
export function filterWorldQuotes(quotes: WorldQuote[]): WorldQuote[] {
  if (quotes.length < 3) return quotes;
  const mid = median(quotes.map((q) => q.price));
  return quotes.filter((q) => {
    const ok = Math.abs(q.price - mid) / mid <= MAX_WORLD_DEVIATION;
    if (!ok) logger.warn(`Dropped outlier world quote ${q.label}: ${q.price} (median ${mid})`);
    return ok;
  });
}
