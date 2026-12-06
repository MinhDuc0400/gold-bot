import axios from 'axios';
import { WorldQuote } from '../types';
import { config } from '../config';
import { logger } from '../utils/logger';

const UA = { 'User-Agent': 'Mozilla/5.0' };

async function fetchGoldAPI(): Promise<WorldQuote> {
  const { data } = await axios.get(config.goldapi.url, {
    timeout: 5_000,
    headers: { 'x-access-token': config.goldapi.key, 'Content-Type': 'application/json' },
  });
  const price = Number(data?.ask ?? data?.price);
  if (!(price > 1000)) throw new Error(`invalid price ${price}`);
  return { label: 'GoldAPI', price, quote: 'USD' };
}

// Binance USDⓈ-M perpetual XAUUSDT (ask)
async function fetchBinanceXAU(): Promise<WorldQuote> {
  const { data } = await axios.get('https://fapi.binance.com/fapi/v1/ticker/bookTicker', {
    params: { symbol: 'XAUUSDT' },
    timeout: 5_000,
    headers: UA,
  });
  const price = Number(data?.askPrice);
  if (!(price > 1000)) throw new Error(`invalid price ${price}`);
  return { label: 'Binance XAU/USDT', price, quote: 'USDT' };
}

// Gate.io spot XAUT/USDT (Tether Gold token, 1 XAUT = 1 troy oz)
async function fetchGateXAUT(): Promise<WorldQuote> {
  const { data } = await axios.get('https://api.gateio.ws/api/v4/spot/tickers', {
    params: { currency_pair: 'XAUT_USDT' },
    timeout: 5_000,
    headers: UA,
  });
  const price = Number(data?.[0]?.lowest_ask);
  if (!(price > 1000)) throw new Error(`invalid price ${price}`);
  return { label: 'Gate XAUT/USDT', price, quote: 'USDT' };
}

async function fetchYahooFinance(): Promise<WorldQuote> {
  const { data } = await axios.get('https://query1.finance.yahoo.com/v8/finance/chart/GC=F', {
    timeout: 5_000,
    headers: UA,
  });
  const price = Number(data?.chart?.result?.[0]?.meta?.regularMarketPrice);
  if (!(price > 1000)) throw new Error(`invalid price ${price}`);
  return { label: 'Yahoo GC=F', price, quote: 'USD' };
}

// Fetch every source in parallel; returns the ones that worked, in priority order.
export async function fetchWorldGoldQuotes(): Promise<WorldQuote[]> {
  const sources = [
    ['GoldAPI', fetchGoldAPI],
    ['Binance XAU/USDT', fetchBinanceXAU],
    ['Gate XAUT/USDT', fetchGateXAUT],
    ['Yahoo GC=F', fetchYahooFinance],
  ] as const;

  const results = await Promise.allSettled(sources.map(([, fn]) => fn()));
  const quotes: WorldQuote[] = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      quotes.push(r.value);
      logger.info(`✓ ${r.value.label}: ${r.value.price} ${r.value.quote}/oz`);
    } else {
      logger.warn(`${sources[i][0]} failed: ${(r.reason as Error).message}`);
    }
  });

  if (quotes.length === 0) throw new Error('All world gold sources exhausted');
  return quotes;
}
