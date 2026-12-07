const sent: string[] = [];
jest.mock('telegraf', () => ({
  Telegraf: jest.fn().mockImplementation(() => ({
    use: jest.fn(), command: jest.fn(), catch: jest.fn(),
    telegram: { sendMessage: jest.fn() },
  })),
}));
jest.mock('../../scrapers', () => ({ getData: jest.fn() }));
jest.mock('../../history/store', () => ({ loadPrevious: jest.fn(), saveSnapshot: jest.fn() }));

import { getData } from '../../scrapers';
import { loadPrevious, saveSnapshot } from '../../history/store';
import { buildAndSend } from '../../bot/telegram';

const data = {
  vnPrices: [{ brand: 'SJC', label: 'SJC', buyPrice: 1, sellPrice: 2 }],
  worldQuotes: [{ label: 'GoldAPI', price: 4000, quote: 'USD' }],
  exchangeRate: 26_000, p2pRates: [], timestamp: new Date(),
};

beforeEach(() => { sent.length = 0; jest.clearAllMocks(); (getData as jest.Mock).mockResolvedValue(data); });

test('sends once then saves once, even when loading previous fails', async () => {
  (loadPrevious as jest.Mock).mockRejectedValue(new Error('down'));
  const order: string[] = [];
  (saveSnapshot as jest.Mock).mockImplementation(async () => { order.push('save'); });
  await buildAndSend(async (t) => { order.push('send'); sent.push(t); });
  expect(sent).toHaveLength(1);
  expect(order).toEqual(['send', 'save']);
});

test('passes previous snapshot into the message', async () => {
  (loadPrevious as jest.Mock).mockResolvedValue({ date: '2026-12-06', isYesterday: true, snapshot: { 'vn.SJC.buy': 0 } });
  await buildAndSend(async (t) => { sent.push(t); });
  expect(sent[0]).toContain('So với hôm qua');
});
