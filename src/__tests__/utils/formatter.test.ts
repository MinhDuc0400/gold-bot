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
    expect(summary).toContain('<b>BÁN vàng:</b> SJC — <b>134.000.000</b>');
    expect(summary).toContain('<b>MUA vàng:</b> Bảo Tín Mạnh Hải — <b>137.700.000</b>');
    expect(summary).toContain('<b>BÁN USDT:</b> Binance P2P — <b>26.600</b>');
    expect(summary).toContain('<b>MUA USDT:</b> Binance P2P — <b>26.700</b>');
    expect(summary).not.toContain('USD/VND Vietcombank');
    expect(summary).not.toContain('XAU/USDT');
    expect(rest).toContain('USD/VND Vietcombank: 26.500');
    expect(rest).toContain('Binance XAU/USDT');
    expect(rest).toContain('<b>134.000.000</b> <i>(cao nhất)</i>');
    expect(rest).toContain('<b>137.700.000</b> <i>(thấp nhất)</i>');
    expect(rest).toContain('Chênh mua–bán: 4.000.000');
  });

  test('no explanatory notes under best sell/buy in the summary', () => {
    const [summary] = formatGoldMessage(mockData).split('<blockquote expandable>');
    expect(summary).not.toContain('giá mua vào cao nhất');
    expect(summary).not.toContain('giá bán ra thấp nhất');
  });

  test('lists every P2P source; USDT quotes convert with the mean of their mids', () => {
    const msg = formatGoldMessage({
      ...mockData,
      p2pRates: [
        { label: 'Binance P2P', buy: 26_700, sell: 26_600 },
        { label: 'Bybit P2P', buy: 26_500, sell: 26_300 },
      ],
    });
    const [summary] = msg.split('<blockquote expandable>');
    // sell = highest you receive (Binance 26.600), buy = lowest you pay (Bybit 26.500)
    expect(summary).toContain('<b>BÁN USDT:</b> Binance P2P — <b>26.600</b>');
    expect(summary).toContain('<b>MUA USDT:</b> Bybit P2P — <b>26.500</b>');
    expect(msg.split('<blockquote expandable>')[1]).toContain('USDT/VND Bybit P2P: mua 26.500 · bán 26.300');
    const mean = (26_650 + 26_400) / 2;
    expect(msg).toContain(Math.round((4068.5 * mean) / 0.8294).toLocaleString('vi-VN'));
  });

  test('blank line separates USDT lines from the SJC-vs-world line', () => {
    const [summary] = formatGoldMessage(mockData).split('<blockquote expandable>');
    expect(summary).toMatch(/MUA USDT:[^\n]*\n\n<b>SJC bán so với thế giới/);
  });

  test('uses no emoji and no <code> chips', () => {
    const msg = formatGoldMessage(mockData);
    expect(msg).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(msg).not.toContain('<code>');
  });

  test('ties list every brand', () => {
    const msg = formatGoldMessage({
      ...mockData,
      vnPrices: [
        { brand: 'SJC', label: 'SJC', buyPrice: 134_000_000, sellPrice: 138_000_000 },
        { brand: 'BTMC', label: 'Bảo Tín Minh Châu', buyPrice: 134_000_000, sellPrice: 138_000_000 },
      ],
    });
    expect(msg).toContain('SJC, Bảo Tín Minh Châu');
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
    expect(summary).toContain('<b>USD/VND</b> (Vietcombank): <b>26.500</b>');
  });

  test('handles missing VN prices and P2P', () => {
    const msg = formatGoldMessage({ ...mockData, vnPrices: [], p2pRates: [] });
    expect(msg).toContain('N/A');
  });
});
