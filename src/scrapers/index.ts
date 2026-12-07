import { GoldData } from '../types';
import { logger } from '../utils/logger';
import { fetchVNGoldPrices } from './vnGold';
import { fetchWorldGoldQuotes } from './worldGold';
import { filterVNPrices, filterWorldQuotes } from '../utils/sanity';
import { toCay } from '../history/snapshot';
import { fetchExchangeRate, fetchP2PRates } from './exchange';

export async function getData(): Promise<GoldData> {
  logger.info('=== Starting data fetch ===');

  // VN price has a hard 6s budget — if BTMC is slow, skip it rather than timing out Vercel
  const vnPromise = Promise.race([
    fetchVNGoldPrices().catch((e) => {
      logger.warn(`VN gold unavailable: ${e.message}`);
      return null;
    }),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 7_000)),
  ]);

  const [vnResult, rawWorldQuotes, exchangeRate, p2pRates] = await Promise.all([
    vnPromise,
    fetchWorldGoldQuotes(),
    fetchExchangeRate(),
    fetchP2PRates(),
  ]);

  const worldQuotes = filterWorldQuotes(rawWorldQuotes);
  const base = { worldQuotes, exchangeRate, p2pRates };
  const worldCay = toCay(worldQuotes[0], { ...base, vnPrices: [], timestamp: new Date() });

  const data: GoldData = {
    vnPrices: filterVNPrices(vnResult ?? [], worldCay),
    worldQuotes,
    exchangeRate,
    p2pRates,
    timestamp: new Date(),
  };

  logger.info(`✓ Data fetched — VN: ${vnResult ? vnResult.length + ' brands' : 'unavailable'}`);
  return data;
}
