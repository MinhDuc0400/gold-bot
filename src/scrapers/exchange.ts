import axios from 'axios';
import { config } from '../config';
import { P2PRate } from '../types';
import { logger } from '../utils/logger';

async function fetchVietcombank(): Promise<number | null> {
  try {
    const response = await axios.get(config.vietcombank.url, {
      timeout: 5_000,
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });

    // Parse <Exrate CurrencyCode="USD" ... Transfer="26,114.00" ... />
    const match = response.data.match(
      /CurrencyCode="USD"[^>]*Transfer="([\d,]+\.?\d*)"/
    );

    if (!match) throw new Error('USD rate not found in Vietcombank XML');

    const rate = parseFloat(match[1].replace(/,/g, ''));
    if (!rate || rate < 20_000) throw new Error(`Invalid rate: ${rate}`);

    logger.info(`✓ Vietcombank USD/VND: ${rate.toLocaleString()}`);
    return rate;
  } catch (error) {
    logger.warn(`Vietcombank rate failed: ${(error as Error).message}`);
    return null;
  }
}

export async function fetchExchangeRate(): Promise<number> {
  const live = await fetchVietcombank();
  if (live) return live;

  // Fallback to .env value
  const envRate = parseInt(process.env.USD_TO_VND_RATE ?? '0', 10);
  if (envRate > 20_000) {
    logger.info(`Using .env fallback rate: ${envRate}`);
    return envRate;
  }

  logger.warn('No exchange rate available, using default 26500');
  return config.conversion.defaultUsdToVnd;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const P2P_HEADERS = { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' };
const validRate = (p: number) => p > 20_000 && p < 40_000;

// Binance P2P: median of the top 5 ads per side.
// tradeType BUY = you buy USDT (pay VND); SELL = you sell USDT (receive VND).
async function binanceSide(tradeType: 'BUY' | 'SELL'): Promise<number> {
  const { data } = await axios.post(
    'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search',
    { fiat: 'VND', page: 1, rows: 5, tradeType, asset: 'USDT', countries: [], proMerchantAds: false, shieldMerchantAds: false, publisherType: null, payTypes: [] },
    { timeout: 5_000, headers: P2P_HEADERS }
  );
  const prices: number[] = (data?.data ?? []).map((d: any) => Number(d?.adv?.price)).filter(validRate);
  if (prices.length === 0) throw new Error(`no ${tradeType} ads`);
  return median(prices);
}

// Bybit P2P (public web endpoint). side "1" = merchants selling (you buy), "0" = merchants buying (you sell).
async function bybitSide(side: '0' | '1'): Promise<number> {
  const { data } = await axios.post(
    'https://api2.bybit.com/fiat/otc/item/online',
    { userId: '', tokenId: 'USDT', currencyId: 'VND', payment: [], side, size: '5', page: '1', amount: '', authMaker: false, canTrade: false },
    { timeout: 5_000, headers: P2P_HEADERS }
  );
  const prices: number[] = (data?.result?.items ?? []).slice(0, 5).map((d: any) => Number(d?.price)).filter(validRate);
  if (prices.length === 0) throw new Error(`no side ${side} ads`);
  return median(prices);
}

// Not available server-side: Gate.io P2P (Akamai 403 / signed API), MEXC P2P (no public endpoint found).
const P2P_SOURCES: { label: string; buy: () => Promise<number>; sell: () => Promise<number> }[] = [
  { label: 'Binance P2P', buy: () => binanceSide('BUY'), sell: () => binanceSide('SELL') },
  { label: 'Bybit P2P', buy: () => bybitSide('1'), sell: () => bybitSide('0') },
];

export async function fetchP2PRates(): Promise<P2PRate[]> {
  const results = await Promise.allSettled(
    P2P_SOURCES.map(async (src) => {
      const [buy, sell] = await Promise.all([src.buy(), src.sell()]);
      return { label: src.label, buy, sell } as P2PRate;
    })
  );
  const out: P2PRate[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      out.push(r.value);
      logger.info(`✓ ${r.value.label} USDT/VND: buy=${r.value.buy} sell=${r.value.sell}`);
    } else {
      logger.warn(`${P2P_SOURCES[i].label} failed: ${(r.reason as Error).message}`);
    }
  });
  return out;
}
