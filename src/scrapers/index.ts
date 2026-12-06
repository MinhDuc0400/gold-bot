import { GoldData } from '../types';
import { logger } from '../utils/logger';
import { fetchVNGoldPrices } from './vnGold';
import { fetchWorldGoldPrice } from './worldGold';
import { fetchExchangeRate } from './exchange';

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

  const [vnResult, worldResult, exchangeRate] = await Promise.all([
    vnPromise,
    fetchWorldGoldPrice(),
    fetchExchangeRate(),
  ]);

  const data: GoldData = {
    vnPrices: vnResult ?? [],
    worldPrice: { askPrice: worldResult.askPrice, source: worldResult.source },
    exchangeRate,
    timestamp: new Date(),
  };

  logger.info(`✓ Data fetched — VN: ${vnResult ? vnResult.length + ' brands' : 'unavailable'}`);
  return data;
}
