import { formatGoldMessage } from '../../utils/formatter';
import { GoldData } from '../../types';

const mockData: GoldData = {
  vnPrices: [
    { brand: 'SJC', label: 'SJC', buyPrice: 134_000_000, sellPrice: 138_000_000 },
    { brand: 'BTMC', label: 'Bảo Tín Minh Châu', buyPrice: 133_200_000, sellPrice: 138_000_000 },
    { brand: 'BTMH', label: 'Bảo Tín Mạnh Hải', buyPrice: 132_700_000, sellPrice: 137_700_000 },
  ],
  worldPrice: { askPrice: 4070.25, source: 'goldapi' },
  exchangeRate: 26_500,
  timestamp: new Date(),
};

describe('formatGoldMessage', () => {
  test('lists all three VN brands', () => {
    const msg = formatGoldMessage(mockData);
    expect(msg).toContain('SJC');
    expect(msg).toContain('Bảo Tín Minh Châu');
    expect(msg).toContain('Bảo Tín Mạnh Hải');
    expect(msg).toContain('137.700.000');
  });

  test('shows positive delta', () => {
    const msg = formatGoldMessage(mockData);
    expect(msg).toContain('📈');
    expect(msg).toContain('+');
  });

  test('handles missing VN prices', () => {
    const msg = formatGoldMessage({ ...mockData, vnPrices: [] });
    expect(msg).toContain('N/A');
  });
});
