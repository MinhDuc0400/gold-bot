import { parseTygiaRows, parseBlackMarket, toInt } from '../../scrapers/vnGold';

const row = (name: string, a: string, b: string) => `<tr><td>${name}</td><td>${a}</td><td>${b}</td></tr>`;

describe('toInt', () => {
  test('ignores the day-change that follows the price', () => {
    expect(toInt('133,500 800')).toBe(133_500);
    expect(toInt('137,500 -200')).toBe(137_500);
    expect(toInt('134,000')).toBe(134_000);
    expect(toInt('133,500800')).toBe(133_500); // change glued to the price, as on the live page
    expect(toInt('26650')).toBe(26_650);
    expect(toInt('26,600 -400')).toBe(26_600);
    expect(toInt('')).toBeNaN();
  });
});

describe('parseTygiaRows', () => {
  test('rows with change arrows still parse to the right VND/cây', () => {
    const html = `<table>${row('Vàng miếng SJC', '134,000', '138,000')}${row('Bảo Tín Minh Châu', '133,000 <b>-200</b>', '137,000 -1,000')}${row('Bảo Tín Mạnh Hải', '133,500<span>↑</span>800', '137,500 <span>↓-200</span>')}</table>`;
    const out = parseTygiaRows(html);
    const btmh = out.find((p) => p.brand === 'BTMH')!;
    expect(btmh.buyPrice).toBe(133_500_000);
    expect(btmh.sellPrice).toBe(137_500_000);
    expect(out.find((p) => p.brand === 'BTMC')!.buyPrice).toBe(133_000_000);
  });
});

describe('more brands and black-market USD', () => {
  const html = `<table>${row('Vàng miếng SJC', '134,000', '138,000')}${row('DOJI SG', '133,000-1,000', '137,000-1,000')}${row('DOJI HN', '133,000-1,000', '137,000-1,000')}${row('Phú Qúy SJC', '132,000-500', '137,000-1,000')}${row('Mi Hồng', '135,000-1,000', '136,500-1,000')}${row('USD chợ đen', '26,600 -400', '26,650 -400')}</table>`;

  test('parses DOJI, Phú Quý (site typo "Qúy") and Mi Hồng', () => {
    const out = parseTygiaRows(html);
    const by = (b: string) => out.find((p) => p.brand === b)!;
    expect(by('DOJI')).toMatchObject({ label: 'DOJI', buyPrice: 133_000_000, sellPrice: 137_000_000 });
    expect(by('PHUQUY')).toMatchObject({ label: 'Phú Quý SJC', buyPrice: 132_000_000, sellPrice: 137_000_000 });
    expect(by('MIHONG')).toMatchObject({ label: 'Mi Hồng', buyPrice: 135_000_000, sellPrice: 136_500_000 });
  });

  test('also accepts the correctly spelled "Phú Quý SJC"', () => {
    expect(parseTygiaRows(`<table>${row('Phú Quý SJC', '132,000', '137,000')}</table>`)[0].brand).toBe('PHUQUY');
  });

  test('black market: site mua = you receive (sell), site bán = you pay (buy)', () => {
    expect(parseBlackMarket(html)).toEqual({ buy: 26_650, sell: 26_600 });
  });

  test('black market: missing row or absurd values give null', () => {
    expect(parseBlackMarket('<table></table>')).toBeNull();
    expect(parseBlackMarket(`<table>${row('USD chợ đen', '26', '27')}</table>`)).toBeNull();
  });
});
