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

/**
 * Telegram HTML message. The top lines are always visible; the expandable
 * blockquote holds the full detail and is collapsed by default.
 */
export function formatGoldMessage(data: GoldData): string {
  const ref = data.worldQuotes[0];
  const refCay = toCay(ref, data);
  const d = data.timestamp;
  const when = `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })} · ${d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`;

  const head: string[] = [`🏆 <b>GIÁ VÀNG MIẾNG</b> · ${when}`];
  const detail: string[] = [];

  if (data.vnPrices.length > 0) {
    const best = bestBrands(data.vnPrices);
    head.push(`🔝 Bán vàng được giá nhất: <b>${esc(names(best.sellAt))}</b> — ${fmt(best.maxBuy)}`);
    head.push(`🛒 Mua vàng rẻ nhất: <b>${esc(names(best.buyAt))}</b> — ${fmt(best.minSell)}`);

    detail.push('<b>🇻🇳 Vàng miếng (Mua vào / Bán ra, VND/cây)</b>');
    for (const p of data.vnPrices) {
      const tagBuy = p.buyPrice === best.maxBuy ? ' 🔝' : '';
      const tagSell = p.sellPrice === best.minSell ? ' ✅' : '';
      detail.push(`• ${esc(p.label)}: ${fmt(p.buyPrice)}${tagBuy} / ${fmt(p.sellPrice)}${tagSell}`);
      detail.push(`   chênh mua–bán: ${fmt(p.sellPrice - p.buyPrice)}`);
    }
    detail.push('🔝 mua vào cao nhất · ✅ bán ra thấp nhất');
  } else {
    head.push('🇻🇳 Vàng trong nước: N/A (nguồn đang bảo trì)');
  }

  // Collapsed part shows the USDT/VND P2P rate; falls back to USD/VND only if P2P is unavailable.
  if (data.p2pRates.length > 0) {
    for (const p of data.p2pRates) {
      head.push(`💱 USDT/VND ${esc(p.label)}: mua <b>${fmt(p.buy)}</b> / bán <b>${fmt(p.sell)}</b>`);
    }
  } else {
    head.push(`💱 USD/VND: <b>${fmt(data.exchangeRate)}</b> (Vietcombank)`);
  }

  detail.push('');
  detail.push('<b>🌍 Vàng thế giới (VND/cây)</b>');
  for (const q of data.worldQuotes) {
    detail.push(`• ${esc(q.label)}: ${fmt(toCay(q, data))} (${q.price.toFixed(2)} ${q.quote}/oz)`);
  }

  if (data.vnPrices.length > 0) {
    const vn = data.vnPrices.find((p) => p.brand === 'SJC') ?? data.vnPrices[0];
    const delta = vn.sellPrice - refCay;
    const pct = ((delta / refCay) * 100).toFixed(1);
    const sign = delta > 0 ? '+' : '';
    head.push(`📊 ${esc(vn.label)} bán so với TG: ${delta > 0 ? '📈' : '📉'} ${sign}${pct}% (${sign}${fmt(delta)})`);
    detail.push('');
    detail.push(`<b>📊 Chênh lệch</b> (${esc(vn.label)} bán − ${esc(ref.label)}): ${delta > 0 ? '📈' : '📉'} ${fmt(Math.abs(delta))} VND/cây (${sign}${pct}%)`);
  }

  detail.push('');
  detail.push('<b>💱 Tỷ giá</b>');
  detail.push(`• USD/VND Vietcombank: ${fmt(data.exchangeRate)}`);
  for (const p of data.p2pRates) {
    detail.push(`• USDT/VND ${esc(p.label)}: mua ${fmt(p.buy)} / bán ${fmt(p.sell)}`);
  }

  return `${head.join('\n')}\n<blockquote expandable>${detail.join('\n')}</blockquote>\n<i>Bấm vào khung để xem chi tiết</i>`;
}
