import { GoldData, VNBrandPrice } from '../types';
import { Snapshot, toSnapshot, toCay, fmtDelta, fmtPoints, dayLabel } from '../history/snapshot';

export interface PrevSnapshot {
  date: string;
  isYesterday: boolean;
  snapshot: Snapshot;
}

const fmt = (n: number) => Math.round(n).toLocaleString('vi-VN');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Best place to SELL gold = highest "mua vào"; best place to BUY gold = lowest "bán ra". Ties are all returned.
function bestBrands(prices: VNBrandPrice[]) {
  const maxBuy = Math.max(...prices.map((p) => p.buyPrice));
  const minSell = Math.min(...prices.map((p) => p.sellPrice));
  return {
    maxBuy,
    minSell,
    sellAt: prices.filter((p) => p.buyPrice === maxBuy),
    buyAt: prices.filter((p) => p.sellPrice === minSell),
  };
}

const names = (ps: VNBrandPrice[]) => ps.map((p) => p.label).join(', ');

const sgn = (n: number) => (n > 0 ? '+' : n < 0 ? '-' : '');

/**
 * Telegram HTML message, no icons/colors (Telegram can't colour text).
 * Top lines are always visible; the expandable blockquote holds the full
 * detail and is collapsed by default. Emphasis = bold + plain-word labels.
 */
export function formatGoldMessage(data: GoldData, prev?: PrevSnapshot | null): string {
  const cur = toSnapshot(data);
  const old: Snapshot = prev?.snapshot ?? {};
  const d = (key: string) => fmtDelta(cur[key], old[key]);
  const ref = data.worldQuotes[0];
  const refCay = toCay(ref, data);

  const head: string[] = ['<b>GIÁ VÀNG MIẾNG</b>', ''];
  const detail: string[] = [];
  if (prev) {
    detail.push(prev.isYesterday ? 'So với hôm qua' : `So với ${dayLabel(prev.date)} (không có dữ liệu hôm qua)`);
    detail.push('');
  }

  if (data.vnPrices.length > 0) {
    const best = bestBrands(data.vnPrices);
    head.push(`<b>BÁN vàng:</b> ${esc(names(best.sellAt))} — <b>${fmt(best.maxBuy)}</b>${d(`vn.${best.sellAt[0].brand}.buy`)}`);
    head.push(`<b>MUA vàng:</b> ${esc(names(best.buyAt))} — <b>${fmt(best.minSell)}</b>${d(`vn.${best.buyAt[0].brand}.sell`)}`);

    detail.push('<b>VÀNG MIẾNG (VND/cây)</b>');
    for (const p of data.vnPrices) {
      const buyTag = p.buyPrice === best.maxBuy ? ' <i>(cao nhất)</i>' : '';
      const sellTag = p.sellPrice === best.minSell ? ' <i>(thấp nhất)</i>' : '';
      const buy = p.buyPrice === best.maxBuy ? `<b>${fmt(p.buyPrice)}</b>` : fmt(p.buyPrice);
      const sell = p.sellPrice === best.minSell ? `<b>${fmt(p.sellPrice)}</b>` : fmt(p.sellPrice);
      detail.push('');
      detail.push(`<b>${esc(p.label)}</b>`);
      detail.push(`Mua vào: ${buy}${d(`vn.${p.brand}.buy`)}${buyTag}`);
      detail.push(`Bán ra: ${sell}${d(`vn.${p.brand}.sell`)}${sellTag}`);
      detail.push(`Chênh mua–bán: ${fmt(p.sellPrice - p.buyPrice)}`);
    }
  } else {
    head.push('<b>Vàng trong nước:</b> N/A (nguồn đang bảo trì)');
  }

  head.push('');
  // Collapsed part: best USDT/VND across P2P sources (sell = highest you receive, buy = lowest you pay).
  // Falls back to USD/VND only if no P2P source is available.
  if (data.p2pRates.length > 0) {
    const maxSell = Math.max(...data.p2pRates.map((p) => p.sell));
    const minBuy = Math.min(...data.p2pRates.map((p) => p.buy));
    const sellAtList = data.p2pRates.filter((x) => x.sell === maxSell);
    const buyAtList = data.p2pRates.filter((x) => x.buy === minBuy);
    const sellAtP = sellAtList[0];
    const buyAtP = buyAtList[0];
    const sellAt = sellAtList.map((x) => x.label).join(', ');
    const buyAt = buyAtList.map((x) => x.label).join(', ');
    head.push(`<b>BÁN USDT:</b> ${esc(sellAt)} — <b>${fmt(maxSell)}</b>${d(`p2p.${sellAtP.label}.sell`)}`);
    head.push(`<b>MUA USDT:</b> ${esc(buyAt)} — <b>${fmt(minBuy)}</b>${d(`p2p.${buyAtP.label}.buy`)}`);
  } else {
    head.push(`<b>USD/VND</b> (Vietcombank): <b>${fmt(data.exchangeRate)}</b>`);
  }

  if (data.blackMarket) {
    head.push(`<b>BÁN USD chợ đen:</b> <b>${fmt(data.blackMarket.sell)}</b>${d('fx.black.sell')}`);
    head.push(`<b>MUA USD chợ đen:</b> <b>${fmt(data.blackMarket.buy)}</b>${d('fx.black.buy')}`);
  }

  detail.push('');
  detail.push('<b>VÀNG THẾ GIỚI (VND/cây)</b>');
  for (const q of data.worldQuotes) {
    detail.push(`${esc(q.label)}: ${fmt(toCay(q, data))}${d(`world.${q.label}`)} (${q.price.toFixed(2)} ${q.quote}/oz)`);
  }

  if (data.vnPrices.length > 0) {
    const vn = data.vnPrices.find((p) => p.brand === 'SJC') ?? data.vnPrices[0];
    const delta = vn.sellPrice - refCay;
    const pct = ((delta / refCay) * 100).toFixed(1);
    head.push('');
    head.push(`<b>${esc(vn.label)} bán so với thế giới:</b> ${sgn(delta)}${pct.replace('-', '')}% (${sgn(delta)}${fmt(Math.abs(delta))})${fmtPoints(cur['gap.pct'], old['gap.pct'])}`);
    detail.push('');
    detail.push(`<b>CHÊNH LỆCH</b> (${esc(vn.label)} bán − ${esc(ref.label)}): ${sgn(delta)}${fmt(Math.abs(delta))} VND/cây (${sgn(delta)}${pct.replace('-', '')}%)`);
  }

  detail.push('');
  detail.push('<b>TỶ GIÁ</b>');
  detail.push(`USD/VND Vietcombank: ${fmt(data.exchangeRate)}`);
  if (data.blackMarket) {
    detail.push(`USD/VND chợ đen: mua ${fmt(data.blackMarket.buy)}${d('fx.black.buy')} · bán ${fmt(data.blackMarket.sell)}${d('fx.black.sell')}`);
  }
  for (const p of data.p2pRates) {
    detail.push(`USDT/VND ${esc(p.label)}: mua ${fmt(p.buy)}${d(`p2p.${p.label}.buy`)} · bán ${fmt(p.sell)}${d(`p2p.${p.label}.sell`)}`);
  }

  return `${head.join('\n')}\n<blockquote expandable>${detail.join('\n')}</blockquote>\n<i>Bấm vào khung để xem chi tiết</i>`;
}
