import { GoldData, VNBrandPrice, WorldQuote } from '../types';
import { config } from '../config';

const fmt = (n: number) => Math.round(n).toLocaleString('vi-VN');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// USDT quotes convert with the P2P mid rate (falls back to the USD rate if P2P is down).
function rateFor(q: WorldQuote, data: GoldData): number {
  if (q.quote === 'USDT' && data.p2pRates.length > 0) {
    const p = data.p2pRates[0];
    return (p.buy + p.sell) / 2;
  }
  return data.exchangeRate;
}

const toCay = (q: WorldQuote, data: GoldData) => (q.price * rateFor(q, data)) / config.conversion.ozToCay;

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
export function formatGoldMessage(data: GoldData): string {
  const ref = data.worldQuotes[0];
  const refCay = toCay(ref, data);

  const head: string[] = ['<b>GIÁ VÀNG MIẾNG</b>', ''];
  const detail: string[] = [];

  if (data.vnPrices.length > 0) {
    const best = bestBrands(data.vnPrices);
    head.push(`<b>BÁN vàng:</b> ${esc(names(best.sellAt))} — <b>${fmt(best.maxBuy)}</b>`);
    head.push('<i>giá mua vào cao nhất</i>');
    head.push('');
    head.push(`<b>MUA vàng:</b> ${esc(names(best.buyAt))} — <b>${fmt(best.minSell)}</b>`);
    head.push('<i>giá bán ra thấp nhất</i>');

    detail.push('<b>VÀNG MIẾNG (VND/cây)</b>');
    for (const p of data.vnPrices) {
      const buyTag = p.buyPrice === best.maxBuy ? ' <i>(cao nhất)</i>' : '';
      const sellTag = p.sellPrice === best.minSell ? ' <i>(thấp nhất)</i>' : '';
      const buy = p.buyPrice === best.maxBuy ? `<b>${fmt(p.buyPrice)}</b>` : fmt(p.buyPrice);
      const sell = p.sellPrice === best.minSell ? `<b>${fmt(p.sellPrice)}</b>` : fmt(p.sellPrice);
      detail.push('');
      detail.push(`<b>${esc(p.label)}</b>`);
      detail.push(`Mua vào: ${buy}${buyTag}`);
      detail.push(`Bán ra: ${sell}${sellTag}`);
      detail.push(`Chênh mua–bán: ${fmt(p.sellPrice - p.buyPrice)}`);
    }
  } else {
    head.push('<b>Vàng trong nước:</b> N/A (nguồn đang bảo trì)');
  }

  head.push('');
  // Collapsed part shows the USDT/VND P2P rate; falls back to USD/VND only if P2P is unavailable.
  if (data.p2pRates.length > 0) {
    for (const p of data.p2pRates) {
      head.push(`<b>USDT/VND</b> (${esc(p.label)}): mua <b>${fmt(p.buy)}</b> · bán <b>${fmt(p.sell)}</b>`);
    }
  } else {
    head.push(`<b>USD/VND</b> (Vietcombank): <b>${fmt(data.exchangeRate)}</b>`);
  }

  detail.push('');
  detail.push('<b>VÀNG THẾ GIỚI (VND/cây)</b>');
  for (const q of data.worldQuotes) {
    detail.push(`${esc(q.label)}: ${fmt(toCay(q, data))} (${q.price.toFixed(2)} ${q.quote}/oz)`);
  }

  if (data.vnPrices.length > 0) {
    const vn = data.vnPrices.find((p) => p.brand === 'SJC') ?? data.vnPrices[0];
    const delta = vn.sellPrice - refCay;
    const pct = ((delta / refCay) * 100).toFixed(1);
    head.push(`<b>${esc(vn.label)} bán so với thế giới:</b> ${sgn(delta)}${pct.replace('-', '')}% (${sgn(delta)}${fmt(Math.abs(delta))})`);
    detail.push('');
    detail.push(`<b>CHÊNH LỆCH</b> (${esc(vn.label)} bán − ${esc(ref.label)}): ${sgn(delta)}${fmt(Math.abs(delta))} VND/cây (${sgn(delta)}${pct.replace('-', '')}%)`);
  }

  detail.push('');
  detail.push('<b>TỶ GIÁ</b>');
  detail.push(`USD/VND Vietcombank: ${fmt(data.exchangeRate)}`);
  for (const p of data.p2pRates) {
    detail.push(`USDT/VND ${esc(p.label)}: mua ${fmt(p.buy)} · bán ${fmt(p.sell)}`);
  }

  return `${head.join('\n')}\n<blockquote expandable>${detail.join('\n')}</blockquote>\n<i>Bấm vào khung để xem chi tiết</i>`;
}
