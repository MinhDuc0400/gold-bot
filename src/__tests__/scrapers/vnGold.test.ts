import { parseTygiaRows, toInt } from '../../scrapers/vnGold';

const row = (name: string, a: string, b: string) => `<tr><td>${name}</td><td>${a}</td><td>${b}</td></tr>`;

describe('toInt', () => {
  test('ignores the day-change that follows the price', () => {
    expect(toInt('133,500 800')).toBe(133_500);
    expect(toInt('137,500 -200')).toBe(137_500);
    expect(toInt('134,000')).toBe(134_000);
    expect(toInt('')).toBeNaN();
  });
});

describe('parseTygiaRows', () => {
  test('rows with change arrows still parse to the right VND/cây', () => {
    const html = `<table>${row('Vàng miếng SJC', '134,000', '138,000')}${row('Bảo Tín Minh Châu', '133,000 <b>-200</b>', '137,000 -1,000')}${row('Bảo Tín Mạnh Hải', '133,500 <span>↑800</span>', '137,500 <span>↓-200</span>')}</table>`;
    const out = parseTygiaRows(html);
    const btmh = out.find((p) => p.brand === 'BTMH')!;
    expect(btmh.buyPrice).toBe(133_500_000);
    expect(btmh.sellPrice).toBe(137_500_000);
    expect(out.find((p) => p.brand === 'BTMC')!.buyPrice).toBe(133_000_000);
  });
});
