import { formatGoldMessage } from '../../utils/formatter';
import { GoldData } from '../../types';

const mockData: GoldData = {
  vnPrices: [
    { brand: 'SJC', label: 'SJC', buyPrice: 134_000_000, sellPrice: 138_000_000 },
    { brand: 'BTMC', label: 'Bảo Tín Minh Châu', buyPrice: 133_200_000, sellPrice: 138_000_000 },
    { brand: 'BTMH', label: 'Bảo Tín Mạnh Hải', buyPrice: 132_700_000, sellPrice: 137_700_000 },
  ],
  worldQuotes: [
    { label: 'GoldAPI', price: 4070.25, quote: 'USD' },
    { label: 'Binance XAU/USDT', price: 4068.5, quote: 'USDT' },
  ],
  exchangeRate: 26_500,
  p2pRates: [{ label: 'Binance P2P', buy: 26_700, sell: 26_600 }],
  timestamp: new Date(),
};

describe('formatGoldMessage', () => {
  test('lists all three VN brands', () => {
    const msg = formatGoldMessage(mockData);
    expect(msg).toContain('Bảo Tín Minh Châu');
    expect(msg).toContain('Bảo Tín Mạnh Hải');
    expect(msg).toContain('137.700.000');
  });

  test('summary above the collapsed block names best sell and best buy', () => {
    const msg = formatGoldMessage(mockData);
    const [summary, rest] = msg.split('<blockquote expandable>');
    expect(summary).toContain('Bán vàng được giá nhất: <b>SJC</b> — 134.000.000');
    expect(summary).toContain('Mua vàng rẻ nhất: <b>Bảo Tín Mạnh Hải</b> — 137.700.000');
    expect(summary).toContain('USDT/VND Binance P2P: mua <b>26.700</b> / bán <b>26.600</b>');
    expect(summary).not.toContain('USD/VND Vietcombank');
    expect(rest).toContain('USD/VND Vietcombank: 26.500');
    expect(summary).not.toContain('XAU/USDT');
    expect(rest).toContain('Binance XAU/USDT');
    expect(rest).toContain('🔝');
  });

  test('ties list every brand', () => {
    const msg = formatGoldMessage({
      ...mockData,
      vnPrices: [
        { brand: 'SJC', label: 'SJC', buyPrice: 134_000_000, sellPrice: 138_000_000 },
        { brand: 'BTMC', label: 'Bảo Tín Minh Châu', buyPrice: 134_000_000, sellPrice: 138_000_000 },
      ],
    });
    expect(msg).toContain('<b>SJC, Bảo Tín Minh Châu</b>');
  });

  test('lists every world source and the P2P rate', () => {
    const msg = formatGoldMessage(mockData);
    expect(msg).toContain('GoldAPI');
    expect(msg).toContain('Binance XAU/USDT');
    expect(msg).toContain('Binance P2P');
  });

  test('USDT quote converts with P2P mid rate, USD quote with Vietcombank rate', () => {
    const msg = formatGoldMessage(mockData);
    const usd = Math.round((4070.25 * 26_500) / 0.8294).toLocaleString('vi-VN');
    const usdt = Math.round((4068.5 * 26_650) / 0.8294).toLocaleString('vi-VN');
    expect(msg).toContain(usd);
    expect(msg).toContain(usdt);
  });

  test('summary falls back to USD/VND when P2P is down', () => {
    const [summary] = formatGoldMessage({ ...mockData, p2pRates: [] }).split('<blockquote expandable>');
    expect(summary).toContain('USD/VND: <b>26.500</b>');
  });

  test('handles missing VN prices and P2P', () => {
    const msg = formatGoldMessage({ ...mockData, vnPrices: [], p2pRates: [] });
    expect(msg).toContain('N/A');
  });
});
