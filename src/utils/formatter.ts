import { GoldData, WorldQuote } from '../types';
import { config } from '../config';

const fmt = (n: number) => Math.round(n).toLocaleString('vi-VN');

// USDT quotes convert with the P2P mid rate (falls back to the USD rate if P2P is down).
function rateFor(q: WorldQuote, data: GoldData): number {
  if (q.quote === 'USDT' && data.p2pRates.length > 0) {
    const p = data.p2pRates[0];
    return (p.buy + p.sell) / 2;
  }
  return data.exchangeRate;
}

const toCay = (q: WorldQuote, data: GoldData) => (q.price * rateFor(q, data)) / config.conversion.ozToCay;

export function formatGoldMessage(data: GoldData): string {
  let vnBlock = '🇻🇳 Vàng trong nước: N/A (nguồn đang bảo trì)';
  let deltaLine = '📊 Chênh lệch: N/A';

  const ref = data.worldQuotes[0];
  const refCay = toCay(ref, data);

  if (data.vnPrices.length > 0) {
    vnBlock =
      '🇻🇳 Vàng miếng (Mua / Bán, VND/cây)\n' +
      data.vnPrices.map((p) => `• ${p.label}: ${fmt(p.buyPrice)} / ${fmt(p.sellPrice)}`).join('\n');

    // Delta: SJC sell vs the reference world quote (falls back to first available brand)
    const vn = data.vnPrices.find((p) => p.brand === 'SJC') ?? data.vnPrices[0];
    const delta = vn.sellPrice - refCay;
    const pct = ((delta / refCay) * 100).toFixed(1);
    deltaLine = `📊 Chênh lệch (${vn.label} bán − ${ref.label}): ${delta > 0 ? '📈' : '📉'} ${fmt(Math.abs(delta))} VND/cây\n   (${delta > 0 ? '+' : ''}${pct}%)`;
  }

  const worldBlock =
    '🌍 Vàng thế giới (VND/cây)\n' +
    data.worldQuotes
      .map((q) => `• ${q.label}: ${fmt(toCay(q, data))} (${q.price.toFixed(2)} ${q.quote}/oz)`)
      .join('\n');

  const rateLines = [`💱 USD/VND (Vietcombank): ${fmt(data.exchangeRate)}`].concat(
    data.p2pRates.map((p) => `💱 USDT/VND ${p.label}: mua ${fmt(p.buy)} / bán ${fmt(p.sell)}`)
  );

  return `
🏆 GIÁ VÀNG HÔM NAY
━━━━━━━━━━━━━━━━━━
${vnBlock}

${worldBlock}
━━━━━━━━━━━━━━━━━━
${deltaLine}

${rateLines.join('\n')}

⏰ ${new Date().toLocaleString('vi-VN')}
  `.trim();
}
