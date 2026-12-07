import { GoldData, WorldQuote } from '../types';
import { config } from '../config';

export type Snapshot = Record<string, number>;

// USDT quotes convert with the P2P mid rate (falls back to the USD rate if P2P is down).
export function rateFor(q: WorldQuote, data: GoldData): number {
  if (q.quote === 'USDT' && data.p2pRates.length > 0) {
    const mids = data.p2pRates.map((p) => (p.buy + p.sell) / 2);
    return mids.reduce((a, b) => a + b, 0) / mids.length;
  }
  return data.exchangeRate;
}

export const toCay = (q: WorldQuote, data: GoldData) => (q.price * rateFor(q, data)) / config.conversion.ozToCay;

export function toSnapshot(data: GoldData): Snapshot {
  const s: Snapshot = {};
  for (const p of data.vnPrices) {
    s[`vn.${p.brand}.buy`] = p.buyPrice;
    s[`vn.${p.brand}.sell`] = p.sellPrice;
  }
  for (const q of data.worldQuotes) s[`world.${q.label}`] = toCay(q, data);
  for (const p of data.p2pRates) {
    s[`p2p.${p.label}.buy`] = p.buy;
    s[`p2p.${p.label}.sell`] = p.sell;
  }
  if (data.blackMarket) {
    s['fx.black.buy'] = data.blackMarket.buy;
    s['fx.black.sell'] = data.blackMarket.sell;
  }
  if (data.vnPrices.length > 0 && data.worldQuotes.length > 0) {
    const vn = data.vnPrices.find((p) => p.brand === 'SJC') ?? data.vnPrices[0];
    const ref = toCay(data.worldQuotes[0], data);
    s['gap.pct'] = ((vn.sellPrice - ref) / ref) * 100;
  }
  return s;
}

const vi = (n: number) => Math.round(n).toLocaleString('vi-VN');

const ok = (n: number | undefined | null): n is number => typeof n === 'number' && Number.isFinite(n);

export function fmtDelta(cur: number, prev: number | undefined): string {
  if (!ok(prev) || !ok(cur)) return '';
  const d = Math.round(cur) - Math.round(prev);
  if (d === 0) return ' (không đổi)';
  return ` (${d > 0 ? '+' : '-'}${vi(Math.abs(d))})`;
}

export function fmtPoints(cur: number | undefined, prev: number | undefined): string {
  if (!ok(cur) || !ok(prev)) return '';
  const tenths = Math.round(cur * 10) - Math.round(prev * 10);
  if (tenths === 0) return ' (không đổi)';
  const abs = (Math.abs(tenths) / 10).toFixed(1).replace('.', ',');
  return ` (${tenths > 0 ? '+' : '-'}${abs} điểm)`;
}

const DAY_MS = 86_400_000;

export function vnDate(d: Date): string {
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

export function priorDates(today: string, days: number): string[] {
  const base = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: days }, (_, i) => new Date(base - (i + 1) * DAY_MS).toISOString().slice(0, 10));
}

export function dayLabel(date: string): string {
  const [, m, d] = date.split('-');
  return `${d}/${m}`;
}
