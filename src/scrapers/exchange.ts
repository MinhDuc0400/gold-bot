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

// Binance P2P USDT/VND: median of the top 5 ads on each side.
// tradeType BUY = you buy USDT (pay VND); SELL = you sell USDT (receive VND).
async function binanceSide(tradeType: 'BUY' | 'SELL'): Promise<number> {
  const { data } = await axios.post(
    'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search',
    { fiat: 'VND', page: 1, rows: 5, tradeType, asset: 'USDT', countries: [], proMerchantAds: false, shieldMerchantAds: false, publisherType: null, payTypes: [] },
    { timeout: 5_000, headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' } }
  );
  const prices: number[] = (data?.data ?? []).map((d: any) => Number(d?.adv?.price)).filter((p: number) => p > 20_000);
  if (prices.length === 0) throw new Error(`no ${tradeType} ads`);
  return median(prices);
}

// Gate.io P2P is behind Akamai bot protection (403) — not available server-side.
export async function fetchP2PRates(): Promise<P2PRate[]> {
  const out: P2PRate[] = [];
  try {
    const [buy, sell] = await Promise.all([binanceSide('BUY'), binanceSide('SELL')]);
    out.push({ label: 'Binance P2P', buy, sell });
    logger.info(`✓ Binance P2P USDT/VND: buy=${buy} sell=${sell}`);
  } catch (e) {
    logger.warn(`Binance P2P failed: ${(e as Error).message}`);
  }
  return out;
}
