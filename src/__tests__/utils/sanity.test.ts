import { toVndPerCay, filterVNPrices, filterWorldQuotes } from '../../utils/sanity';
import { VNBrandPrice, WorldQuote } from '../../types';

const p = (brand: VNBrandPrice['brand'], buyPrice: number, sellPrice: number): VNBrandPrice => ({ brand, label: brand, buyPrice, sellPrice });

describe('toVndPerCay', () => {
  test('thousands of VND are scaled, full VND are kept', () => {
    expect(toVndPerCay(133_500)).toBe(133_500_000);
    expect(toVndPerCay(133_500_800)).toBe(133_500_800);
  });
});

describe('filterVNPrices', () => {
  const good = [p('SJC', 134_000_000, 138_000_000), p('BTMC', 133_200_000, 138_000_000), p('BTMH', 132_700_000, 137_700_000)];
  const ref = 130_000_000;

  test('keeps sane prices untouched', () => {
    expect(filterVNPrices(good, ref)).toEqual(good);
  });
  test('drops the 1000x absurd BTMH row from the report', () => {
    const bad = p('BTMH', 133_500_800_000, 137_500_200_000);
    expect(filterVNPrices([good[0], good[1], bad], ref).map((x) => x.brand)).toEqual(['SJC', 'BTMC']);
  });
  test('drops buy > sell, huge spread, and far-from-world prices', () => {
    expect(filterVNPrices([p('SJC', 138_000_000, 134_000_000)], ref)).toEqual([]);
    expect(filterVNPrices([p('SJC', 100_000_000, 138_000_000)], ref)).toEqual([]);
    expect(filterVNPrices([p('SJC', 60_000_000, 62_000_000)], ref)).toEqual([]);
  });
  test('drops a brand far from the other brands even without a world reference', () => {
    const odd = p('BTMH', 90_000_000, 93_000_000);
    expect(filterVNPrices([good[0], good[1], odd]).map((x) => x.brand)).toEqual(['SJC', 'BTMC']);
  });
  test('works without a world reference', () => {
    expect(filterVNPrices(good)).toEqual(good);
  });
});

describe('filterWorldQuotes', () => {
  const q = (label: string, price: number): WorldQuote => ({ label, price, quote: 'USD' });
  test('drops a quote >5% from the median when there are 3+', () => {
    const out = filterWorldQuotes([q('a', 4000), q('b', 4010), q('c', 5200)]);
    expect(out.map((x) => x.label)).toEqual(['a', 'b']);
  });
  test('leaves one or two quotes alone', () => {
    expect(filterWorldQuotes([q('a', 4000), q('b', 5200)])).toHaveLength(2);
  });
});
