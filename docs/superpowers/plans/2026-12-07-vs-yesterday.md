# So với hôm qua Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show each price's change versus yesterday next to the number in the Telegram gold message, using Upstash Redis snapshots.

**Architecture:** A pure module flattens `GoldData` into a `Snapshot` (flat `Record<string, number>`) and formats deltas. A small store module reads/writes `snap:YYYY-MM-DD` in Upstash (never throws, 1.5 s read budget). `formatGoldMessage(data, prev?)` takes an optional previous snapshot; `telegram.ts` loads it before formatting and saves the new one after sending.

**Tech Stack:** TypeScript, Telegraf, Jest/ts-jest (`roots: src`), `@upstash/redis`.

**Spec:** `docs/superpowers/specs/2026-12-07-vs-yesterday-design.md`

## Global Constraints

- Snapshot key `snap:YYYY-MM-DD` using Vietnam date (UTC+7); TTL 14 days (1209600 s).
- "Yesterday" = key of VN date − 1; fallback = most recent existing key within 7 days before today (show its date).
- Redis env: `KV_REST_API_URL` + `KV_REST_API_TOKEN`, else `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`. No env → feature silently off.
- Read timeout 1.5 s; Redis failure never blocks sending; save is awaited after sending and never throws.
- Delta text: `(+500.000)`, `(-500.000)` (ASCII sign, vi-VN thousands), `(không đổi)` when equal; percentage-point delta `(+0,3 điểm)` with comma decimal, one decimal; no icons.
- Telegram HTML, collapsed head + `<blockquote expandable>` structure unchanged.

## Review Focus

- No previous snapshot at all (first day / Redis down) → message identical to today's output, no delta text.
- Item present today but absent in previous snapshot (new brand/source) → that item shows no delta; others still do.
- Previous snapshot older than yesterday → expanded section names its date (`dd/mm`) instead of "hôm qua".
- VN date boundary: 17:00 UTC on day D is already D+1 in Vietnam; `vnDate` must follow UTC+7.
- Redis env missing, read timeout, or write error → `loadPrevious` returns `null`, `saveSnapshot` resolves, nothing throws.

---

### Task 1: Snapshot and delta helpers (pure)

**Files:**
- Create: `src/history/snapshot.ts`
- Test: `src/__tests__/history/snapshot.test.ts`

**Interfaces:**
- Produces:
  - `export type Snapshot = Record<string, number>`
  - `export function toSnapshot(data: GoldData): Snapshot` — keys: `vn.<brand>.buy`, `vn.<brand>.sell`, `world.<label>` (VND/cây, same conversion as formatter: USDT quotes use mean P2P mid else `exchangeRate`, divided by `config.conversion.ozToCay`), `p2p.<label>.buy`, `p2p.<label>.sell`, `gap.pct` (SJC-or-first brand sell vs first world quote, percent, unrounded; omitted if no VN prices or no world quotes).
  - `export function fmtDelta(cur: number, prev: number | undefined): string` — returns `''` when `prev` undefined; `' (không đổi)'` when `Math.round(cur) === Math.round(prev)`; else `' (+500.000)'`/`' (-500.000)'` (leading space included).
  - `export function fmtPoints(cur: number, prev: number | undefined): string` — same convention, one-decimal with comma, suffix ` điểm`; `' (không đổi)'` when both round to the same one-decimal value.
  - `export function vnDate(d: Date): string` — `YYYY-MM-DD` in UTC+7.
  - `export function priorDates(today: string, days: number): string[]` — the `days` previous dates, nearest first (`today` − 1 … `today` − `days`).
  - `export function dayLabel(date: string): string` — `dd/mm`.

- [ ] **Step 1: Write failing tests** in `snapshot.test.ts`:
  - `toSnapshot` on a fixture (SJC buy 133_000_000 sell 134_000_000; one USD-quoted world quote 4000 USD/oz, exchangeRate 26_000, ozToCay 0.8294; one P2P `{label:'Binance P2P',buy:26_300,sell:26_400}`) yields `['vn.SJC.buy']===133000000`, `['p2p.Binance P2P.sell']===26400`, `['world.<label>']===Math.round-agnostic 4000*26000/0.8294` (use `toBeCloseTo`), and has `gap.pct`.
  - `fmtDelta(134_500_000, 134_000_000) === ' (+500.000)'`; `fmtDelta(133_000_000, 134_000_000) === ' (-1.000.000)'`; `fmtDelta(5, 5) === ' (không đổi)'`; `fmtDelta(5, undefined) === ''`.
  - `fmtPoints(3.4, 3.1) === ' (+0,3 điểm)'`; `fmtPoints(3.0, 3.04) === ' (không đổi)'`; `fmtPoints(1, undefined) === ''`.
  - `vnDate(new Date('2026-12-07T17:00:00Z')) === '2026-12-08'`; `vnDate(new Date('2026-12-07T16:59:00Z')) === '2026-12-07'`.
  - `priorDates('2026-12-01', 3)` equals `['2026-11-30','2026-11-29','2026-11-28']`; `dayLabel('2026-12-05') === '05/12'`.
- [ ] **Step 2: Run** `npx jest src/__tests__/history/snapshot.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the interface above in `src/history/snapshot.ts`. Move `rateFor`/`toCay` out of `formatter.ts` into this file as exported functions (`rateFor`, `toCay`) and import them in the formatter (Task 2), so conversion logic lives once.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat: snapshot and delta helpers`.

---

### Task 2: Formatter shows deltas

**Files:**
- Modify: `src/utils/formatter.ts` (imports from `../history/snapshot`; remove local `rateFor`/`toCay`)
- Test: `src/__tests__/utils/formatter.test.ts`

**Interfaces:**
- Consumes: `toSnapshot`, `fmtDelta`, `fmtPoints`, `dayLabel` from Task 1.
- Produces: `export interface PrevSnapshot { date: string; isYesterday: boolean; snapshot: Snapshot }` and `export function formatGoldMessage(data: GoldData, prev?: PrevSnapshot | null): string` (second arg optional; omitted/`null` → output byte-identical to current).

Placement rules (cur = `toSnapshot(data)`, `p = prev?.snapshot`):
- Head: `BÁN vàng` and `MUA vàng` price get `fmtDelta(best price, p['vn.<brand>.buy'|'.sell'])` using the first best brand's key; `BÁN USDT`/`MUA USDT` likewise with `p2p.<label>.sell|buy` of the first best label; the SJC-vs-world line appends `fmtPoints(cur['gap.pct'], p['gap.pct'])` after the existing `(+x VND)` part.
- Detail: first line (only when `prev`) — `So với hôm qua` if `prev.isYesterday` else `So với ${dayLabel(prev.date)} (không có dữ liệu hôm qua)`, followed by blank line. Each brand `Mua vào`/`Bán ra` line, each world-quote line (before the `(… /oz)` part), each `TỶ GIÁ` P2P line (`mua X<delta> · bán Y<delta>`) gets its own `fmtDelta`. USD/VND line gets no delta (not stored).

- [ ] **Step 1: Write failing tests** (add to existing file, reuse its fixture):
  - With prev where SJC buy is 500_000 lower: head contains `134.000.000 (+500.000)`-style text for the best-sell line (use fixture's real numbers); expanded section contains `So với hôm qua`.
  - `prev.isYesterday=false, date:'2026-12-05'` → contains `So với 05/12 (không có dữ liệu hôm qua)`.
  - prev missing a brand key (delete `vn.BTMH.buy`) → that brand's `Mua vào:` line has no `(`; other brand's does.
  - Equal prices → `(không đổi)` appears; negative → `(-`.
  - `formatGoldMessage(data)` and `formatGoldMessage(data, null)` return identical strings, containing no `So với` and no `điểm`.
- [ ] **Step 2: Run** `npx jest src/__tests__/utils/formatter.test.ts` — Expected: new tests FAIL, old tests PASS.
- [ ] **Step 3: Implement** the placement rules in `formatter.ts`; keep bold on best prices (delta goes outside the `<b>`).
- [ ] **Step 4: Run** `npx jest` — Expected: all PASS.
- [ ] **Step 5: Commit** `feat: show change vs yesterday in message`.

---

### Task 3: Redis store

**Files:**
- Create: `src/history/store.ts`
- Modify: `package.json` / lockfile (`npm install @upstash/redis`)
- Test: `src/__tests__/history/store.test.ts` (use `jest.mock('@upstash/redis')`)

**Interfaces:**
- Consumes: `Snapshot`, `vnDate`, `priorDates` from Task 1; `PrevSnapshot` from Task 2.
- Produces:
  - `export async function saveSnapshot(snap: Snapshot, now?: Date): Promise<void>` — `redis.set('snap:'+vnDate(now), JSON.stringify(snap), { ex: 1209600 })`; never throws (logs `logger.warn`).
  - `export async function loadPrevious(now?: Date): Promise<PrevSnapshot | null>` — one `mget` over `priorDates(today, 7)` keys inside `Promise.race` with a 1500 ms timeout; picks the first non-null in nearest-first order; `isYesterday` is true iff it is index 0; returns `null` on no env, timeout, error, or no hit. Values may come back already parsed (Upstash auto-deserializes) or as string — handle both.

- [ ] **Step 1: Write failing tests** (mock the client's `set`/`mget`):
  - Without any env vars set: `loadPrevious()` resolves `null` and the mock `mget` is not called; `saveSnapshot` resolves without calling `set`.
  - With `KV_REST_API_URL`/`KV_REST_API_TOKEN` set and `mget` resolving `[null, {a:1}, null,…]` → result `{date:<today−2>, isYesterday:false, snapshot:{a:1}}`; first element non-null → `isYesterday:true`.
  - `mget` rejecting → `null`; `mget` never resolving (fake timers advance 1600 ms) → `null`.
  - `set` rejecting → `saveSnapshot` still resolves; `set` called with key `snap:<vnDate>` and `{ ex: 1209600 }`.
  - `UPSTASH_REDIS_REST_*` vars alone also enable the client.
- [ ] **Step 2: Run** `npx jest src/__tests__/history/store.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `store.ts`; create the `Redis` client lazily inside a `getClient()` helper that reads env at call time (tests change env between cases).
- [ ] **Step 4: Run** `npx jest` — Expected: all PASS.
- [ ] **Step 5: Commit** `feat: upstash snapshot store`.

---

### Task 4: Wire into the bot and document

**Files:**
- Modify: `src/bot/telegram.ts` (`/gold` handler and `sendDailyNotification`), `.env.example`, `README.md`

**Interfaces:**
- Consumes: `loadPrevious`, `saveSnapshot` (Task 3), `toSnapshot` (Task 1), `formatGoldMessage(data, prev)` (Task 2).
- Produces: internal helper `async function buildAndSend(send: (text: string) => Promise<unknown>): Promise<void>` in `telegram.ts`: `getData()` and `loadPrevious()` run in parallel; send formatted HTML via `send`; then `await saveSnapshot(toSnapshot(data))`. Both `/gold` and the daily job use it; existing error handling stays outside it.

- [ ] **Step 1: Add a test** in `src/__tests__/bot/telegram.test.ts` mocking `../scrapers`, `../history/store` and the Telegraf bot send: when `loadPrevious` rejects/returns null, the message is still sent once and `saveSnapshot` is called once after the send. Run it — Expected: FAIL.
- [ ] **Step 2: Implement** `buildAndSend`, replace the two call sites.
- [ ] **Step 3: Run** `npx jest && npx tsc --noEmit` — Expected: all PASS, no type errors.
- [ ] **Step 4: Docs.** Add `KV_REST_API_URL`/`KV_REST_API_TOKEN` (commented, "auto-set by Vercel Upstash integration") to `.env.example`; add a short "So với hôm qua" section to `README.md` (how to add the integration, behavior without it).
- [ ] **Step 5: Commit** `feat: wire yesterday comparison into /gold and daily job`.
- [ ] **Step 6 (after user adds the Upstash integration and gets approval to push):** push, confirm the Vercel deployment status via `gh api repos/MinhDuc0400/gold-bot/commits/<sha>/status`, send `/gold` once (no deltas, snapshot saved), then explain that deltas appear from the next day's first message.
