import axios from 'axios';
import { VNBrandPrice } from '../types';
import { config } from '../config';
import { logger } from '../utils/logger';

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; gold-bot/1.0)' };
const CHI_PER_CAY = 10;

// Row label on tygiausd.org → brand. Prices there are in 1,000 VND per cây.
const TYGIA_ROWS: { brand: VNBrandPrice['brand']; label: string; match: string }[] = [
  { brand: 'SJC', label: 'SJC', match: 'Vàng miếng SJC' },
  { brand: 'BTMC', label: 'Bảo Tín Minh Châu', match: 'Bảo Tín Minh Châu' },
  { brand: 'BTMH', label: 'Bảo Tín Mạnh Hải', match: 'Bảo Tín Mạnh Hải' },
];

const stripTags = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const toInt = (s: string) => parseInt(s.replace(/[^\d]/g, ''), 10);

async function fetchTygiausd(): Promise<VNBrandPrice[]> {
  const { data: html } = await axios.get<string>(config.tygiausd.url, {
    timeout: 5_000,
    headers: UA,
    responseType: 'text',
  });

  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) =>
    [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => stripTags(c[1]))
  );

  const out: VNBrandPrice[] = [];
  for (const { brand, label, match } of TYGIA_ROWS) {
    const cells = rows.find((r) => r[0] === match);
    if (!cells) continue;
    const buy = toInt(cells[1] ?? '');
    const sell = toInt(cells[2] ?? '');
    if (buy > 10_000 && sell >= buy) {
      out.push({ brand, label, buyPrice: buy * 1_000, sellPrice: sell * 1_000 });
    }
  }
  return out;
}

// Direct crawl of btmc.vn homepage (server-rendered). Units: 1,000 VND per chỉ.
async function fetchBTMCDirect(): Promise<VNBrandPrice> {
  const { data: html } = await axios.get<string>(config.btmc.url, {
    timeout: 5_000,
    headers: UA,
    responseType: 'text',
  });

  const rowIdx = html.indexOf('VÀNG MIẾNG SJC');
  if (rowIdx === -1) throw new Error('SJC row not found on btmc.vn');
  const rowEnd = html.indexOf('</tr>', rowIdx);
  const row = html.slice(rowIdx, rowEnd === -1 ? undefined : rowEnd);
  const nums = [...row.matchAll(/<b>\s*([\d.,]+)\s*<\/b>/g)].map((m) => toInt(m[1]));
  const [buy, sell] = nums.slice(-2);
  if (nums.length < 3 || !buy || !sell || sell < buy) throw new Error(`Bad BTMC prices: ${buy}/${sell}`);

  return {
    brand: 'BTMC',
    label: 'Bảo Tín Minh Châu',
    buyPrice: buy * 1_000 * CHI_PER_CAY,
    sellPrice: sell * 1_000 * CHI_PER_CAY,
  };
}

export async function fetchVNGoldPrices(): Promise<VNBrandPrice[]> {
  let prices: VNBrandPrice[] = [];
  try {
    prices = await fetchTygiausd();
    logger.info(`✓ tygiausd: ${prices.map((p) => p.brand).join(', ') || 'no rows'}`);
  } catch (e) {
    logger.warn(`tygiausd failed: ${(e as Error).message}`);
  }

  if (!prices.some((p) => p.brand === 'BTMC')) {
    try {
      prices.push(await fetchBTMCDirect());
      logger.info('✓ BTMC direct crawl used');
    } catch (e) {
      logger.warn(`BTMC direct failed: ${(e as Error).message}`);
    }
  }

  if (prices.length === 0) throw new Error('No VN gold source available');
  return prices;
}
