import { GoldData } from '../types';
import { logger } from '../utils/logger';
import { fetchVNGoldPrices } from './vnGold';
import { fetchWorldGoldQuotes } from './worldGold';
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

  const [vnResult, worldQuotes, exchangeRate, p2pRates] = await Promise.all([
    vnPromise,
    fetchWorldGoldQuotes(),
    fetchExchangeRate(),
    fetchP2PRates(),
  ]);

  const data: GoldData = {
    vnPrices: vnResult ?? [],
    worldQuotes,
    exchangeRate,
    p2pRates,
    timestamp: new Date(),
  };

  logger.info(`✓ Data fetched — VN: ${vnResult ? vnResult.length + ' brands' : 'unavailable'}`);
  return data;
}
