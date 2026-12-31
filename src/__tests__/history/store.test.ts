const mget = jest.fn();
const set = jest.fn();
const get = jest.fn();
jest.mock('@upstash/redis', () => ({ Redis: jest.fn().mockImplementation(() => ({ mget, set, get })) }));

import { claimDailySend, loadPrevious, saveSnapshot } from '../../history/store';

const NOW = new Date('2026-12-07T03:00:00Z'); // VN date 2026-12-07
const ENV = ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'];

beforeEach(() => {
  mget.mockReset();
  set.mockReset();
  get.mockReset();
  get.mockResolvedValue(null);
  ENV.forEach((k) => delete process.env[k]);
});
afterEach(() => jest.useRealTimers());

const withKv = () => {
  process.env.KV_REST_API_URL = 'https://x.upstash.io';
  process.env.KV_REST_API_TOKEN = 't';
};

describe('store', () => {
  test('no env: load returns null, save is a no-op', async () => {
    await expect(loadPrevious(NOW)).resolves.toBeNull();
    await expect(saveSnapshot({ a: 1 }, NOW)).resolves.toBeUndefined();
    expect(mget).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  test('yesterday present', async () => {
    withKv();
    mget.mockResolvedValue([{ a: 1 }, null, null, null, null, null, null]);
    await expect(loadPrevious(NOW)).resolves.toEqual({ date: '2026-12-06', isYesterday: true, snapshot: { a: 1 } });
    expect(mget.mock.calls[0][0]).toBe('snap:2026-12-06');
  });

  test('falls back to older snapshot (string values parsed)', async () => {
    withKv();
    mget.mockResolvedValue([null, '{"a":2}', null, null, null, null, null]);
    await expect(loadPrevious(NOW)).resolves.toEqual({ date: '2026-12-05', isYesterday: false, snapshot: { a: 2 } });
  });

  test('UPSTASH_REDIS_REST_* env also works', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://x.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 't';
    mget.mockResolvedValue([{ a: 1 }, null, null, null, null, null, null]);
    expect((await loadPrevious(NOW))?.isYesterday).toBe(true);
  });

  test('error, empty, and timeout all give null', async () => {
    withKv();
    mget.mockRejectedValue(new Error('boom'));
    await expect(loadPrevious(NOW)).resolves.toBeNull();
    mget.mockResolvedValue([null, null, null, null, null, null, null]);
    await expect(loadPrevious(NOW)).resolves.toBeNull();
    jest.useFakeTimers();
    mget.mockReturnValue(new Promise(() => {}));
    const p = loadPrevious(NOW);
    await jest.advanceTimersByTimeAsync(1600);
    await expect(p).resolves.toBeNull();
  });

  test('save writes key with 14-day TTL and swallows errors', async () => {
    withKv();
    set.mockResolvedValue('OK');
    await saveSnapshot({ a: 1 }, NOW);
    expect(set).toHaveBeenCalledWith('snap:2026-12-07', JSON.stringify({ a: 1 }), { ex: 1_209_600 });
    set.mockRejectedValue(new Error('boom'));
    await expect(saveSnapshot({ a: 1 }, NOW)).resolves.toBeUndefined();
  });

  test('save merges into an existing snapshot instead of erasing keys', async () => {
    withKv();
    get.mockResolvedValue({ 'vn.SJC.buy': 1, 'p2p.X.buy': 5 });
    set.mockResolvedValue('OK');
    await saveSnapshot({ 'p2p.X.buy': 6 }, NOW);
    expect(set).toHaveBeenCalledWith('snap:2026-12-07', JSON.stringify({ 'vn.SJC.buy': 1, 'p2p.X.buy': 6 }), { ex: 1_209_600 });
  });

  test('save gives up after 2s when Redis hangs', async () => {
    withKv();
    jest.useFakeTimers();
    get.mockReturnValue(new Promise(() => {}));
    const p = saveSnapshot({ a: 1 }, NOW);
    await jest.advanceTimersByTimeAsync(2100);
    await expect(p).resolves.toBeUndefined();
    expect(set).not.toHaveBeenCalled();
  });
});

describe('claimDailySend', () => {
  test('no env: always allowed', async () => {
    await expect(claimDailySend(NOW)).resolves.toBe(true);
  });
  test('first claim wins, duplicate is refused', async () => {
    withKv();
    set.mockResolvedValueOnce('OK').mockResolvedValueOnce(null);
    await expect(claimDailySend(NOW)).resolves.toBe(true);
    await expect(claimDailySend(NOW)).resolves.toBe(false);
    expect(set.mock.calls[0][0]).toBe('sent:2026-12-07');
    expect(set.mock.calls[0][2]).toMatchObject({ nx: true });
  });
  test('redis error fails open', async () => {
    withKv();
    set.mockRejectedValue(new Error('boom'));
    await expect(claimDailySend(NOW)).resolves.toBe(true);
  });
});
