import { toSnapshot, fmtDelta, fmtPoints, vnDate, priorDates, dayLabel } from '../../history/snapshot';
import { GoldData } from '../../types';

const data: GoldData = {
  vnPrices: [{ brand: 'SJC', label: 'SJC', buyPrice: 133_000_000, sellPrice: 134_000_000 }],
  worldQuotes: [{ label: 'GoldAPI', price: 4000, quote: 'USD' }],
  exchangeRate: 26_000,
  p2pRates: [{ label: 'Binance P2P', buy: 26_300, sell: 26_400 }],
  timestamp: new Date(),
};

describe('toSnapshot', () => {
  test('flattens prices into keyed numbers', () => {
    const s = toSnapshot(data);
    expect(s['vn.SJC.buy']).toBe(133_000_000);
    expect(s['vn.SJC.sell']).toBe(134_000_000);
    expect(s['p2p.Binance P2P.sell']).toBe(26_400);
    expect(s['p2p.Binance P2P.buy']).toBe(26_300);
    expect(s['world.GoldAPI']).toBeCloseTo((4000 * 26_000) / 0.8294, 0);
    expect(typeof s['gap.pct']).toBe('number');
  });
  test('omits gap.pct without VN prices', () => {
    expect(toSnapshot({ ...data, vnPrices: [] })['gap.pct']).toBeUndefined();
  });
});

describe('fmtDelta', () => {
  test('positive, negative, equal, missing', () => {
    expect(fmtDelta(134_500_000, 134_000_000)).toBe(' (+500.000)');
    expect(fmtDelta(133_000_000, 134_000_000)).toBe(' (-1.000.000)');
    expect(fmtDelta(5, 5)).toBe(' (không đổi)');
    expect(fmtDelta(5, undefined)).toBe('');
    expect(fmtDelta(100, null as unknown as number)).toBe('');
    expect(fmtDelta(NaN, 5)).toBe('');
  });
});

describe('fmtPoints', () => {
  test('one decimal with comma', () => {
    expect(fmtPoints(3.4, 3.1)).toBe(' (+0,3 điểm)');
    expect(fmtPoints(3.0, 3.04)).toBe(' (không đổi)');
    expect(fmtPoints(1, undefined)).toBe('');
  });
});

describe('dates', () => {
  test('vnDate follows UTC+7', () => {
    expect(vnDate(new Date('2026-12-07T17:00:00Z'))).toBe('2026-12-08');
    expect(vnDate(new Date('2026-12-07T16:59:00Z'))).toBe('2026-12-07');
  });
  test('priorDates nearest first', () => {
    expect(priorDates('2026-12-01', 3)).toEqual(['2026-11-30', '2026-11-29', '2026-11-28']);
  });
  test('dayLabel', () => {
    expect(dayLabel('2026-12-05')).toBe('05/12');
  });
});
