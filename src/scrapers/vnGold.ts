import axios from 'axios';
import { FxRate, VNBrandPrice } from '../types';
import { config } from '../config';
import { logger } from '../utils/logger';
import { toVndPerCay } from '../utils/sanity';

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; gold-bot/1.0)' };
const CHI_PER_CAY = 10;

// Row labels on tygiausd.org → brand. Prices there are in 1,000 VND per cây.
// "Phú Qúy SJC" (sic) is how the site currently spells it; the correct spelling is accepted too.
const TYGIA_ROWS: { brand: VNBrandPrice['brand']; label: string; match: string[] }[] = [
  { brand: 'SJC', label: 'SJC', match: ['Vàng miếng SJC'] },
  { brand: 'BTMC', label: 'Bảo Tín Minh Châu', match: ['Bảo Tín Minh Châu'] },
  { brand: 'BTMH', label: 'Bảo Tín Mạnh Hải', match: ['Bảo Tín Mạnh Hải'] },
  { brand: 'DOJI', label: 'DOJI', match: ['DOJI SG', 'DOJI HN'] },
  { brand: 'PHUQUY', label: 'Phú Quý SJC', match: ['Phú Qúy SJC', 'Phú Quý SJC'] },
  { brand: 'MIHONG', label: 'Mi Hồng', match: ['Mi Hồng'] },
];

const stripTags = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
// A price cell can also hold the day's change ("133,500 ↑800"), so only the first number counts.
// The change can even be glued on without a space ("133,500800"), so take a properly grouped number
// ("133,500" / "26.650") first and only fall back to a bare digit run.
export const toInt = (s: string) => parseInt((s.match(/\d{1,3}(?:[.,]\d{3})+|\d+/)?.[0] ?? '').replace(/[^\d]/g, ''), 10);

export function parseTygiaRows(html: string): VNBrandPrice[] {
  const rows = tableRows(html);

  const out: VNBrandPrice[] = [];
  for (const { brand, label, match } of TYGIA_ROWS) {
    const cells = rows.find((r) => match.includes(r[0]));
    if (!cells) continue;
    const buy = toVndPerCay(toInt(cells[1] ?? ''));
    const sell = toVndPerCay(toInt(cells[2] ?? ''));
    if (buy > 10_000_000 && sell >= buy) out.push({ brand, label, buyPrice: buy, sellPrice: sell });
  }
  return out;
}

const tableRows = (html: string) =>
  [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) =>
    [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => stripTags(c[1]))
  );

// "USD chợ đen" row: site "Mua" = dealer buys USD (you receive = sell), site "Bán" = you pay (buy).
export function parseBlackMarket(html: string): FxRate | null {
  const cells = tableRows(html).find((r) => r[0] === 'USD chợ đen');
  if (!cells) return null;
  const siteBuy = toInt(cells[1] ?? '');
  const siteSell = toInt(cells[2] ?? '');
  const ok = (n: number) => n > 20_000 && n < 40_000;
  return ok(siteBuy) && ok(siteSell) && siteSell >= siteBuy ? { buy: siteSell, sell: siteBuy } : null;
}

async function fetchTygiausdHtml(): Promise<string> {
  const { data } = await axios.get<string>(config.tygiausd.url, { timeout: 5_000, headers: UA, responseType: 'text' });
  return data;
}

async function fetchTygiausd(): Promise<{ prices: VNBrandPrice[]; blackMarket: FxRate | null }> {
  const html = await fetchTygiausdHtml();
  return { prices: parseTygiaRows(html), blackMarket: parseBlackMarket(html) };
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

export interface VNMarket {
  prices: VNBrandPrice[];
  blackMarket: FxRate | null;
}

export async function fetchVNMarket(): Promise<VNMarket> {
  let prices: VNBrandPrice[] = [];
  let blackMarket: FxRate | null = null;
  try {
    ({ prices, blackMarket } = await fetchTygiausd());
    logger.info(`✓ tygiausd: ${prices.map((p) => p.brand).join(', ') || 'no rows'}; black market USD: ${blackMarket ? 'ok' : 'missing'}`);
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
  return { prices, blackMarket };
}
