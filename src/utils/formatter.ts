import { GoldData } from '../types';
import { config } from '../config';

export function formatGoldMessage(data: GoldData): string {
  const worldCay = (data.worldPrice.askPrice * data.exchangeRate) / config.conversion.ozToCay;
  const fmt = (n: number) => Math.round(n).toLocaleString('vi-VN');

  let vnBlock = '🇻🇳 Vàng trong nước: N/A (nguồn đang bảo trì)';
  let deltaLine = '📊 Chênh lệch: N/A';

  if (data.vnPrices.length > 0) {
    vnBlock =
      '🇻🇳 Vàng miếng (Mua / Bán, VND/cây)\n' +
      data.vnPrices.map((p) => `• ${p.label}: ${fmt(p.buyPrice)} / ${fmt(p.sellPrice)}`).join('\n');

    // Delta of SJC sell price vs world (falls back to first available brand)
    const ref = data.vnPrices.find((p) => p.brand === 'SJC') ?? data.vnPrices[0];
    const delta = ref.sellPrice - worldCay;
    const pct = ((delta / worldCay) * 100).toFixed(1);
    deltaLine = `📊 Chênh lệch (${ref.label} bán − TG): ${delta > 0 ? '📈' : '📉'} ${fmt(Math.abs(delta))} VND/cây\n   (${delta > 0 ? '+' : ''}${pct}%)`;
  }

  return `
🏆 GIÁ VÀNG HÔM NAY
━━━━━━━━━━━━━━━━━━
${vnBlock}

🌍 Vàng TG: ${fmt(worldCay)} VND/cây (${data.worldPrice.askPrice.toFixed(0)} USD/oz)
━━━━━━━━━━━━━━━━━━
${deltaLine}

💱 Tỷ giá: ${fmt(data.exchangeRate)} VND/USD
📍 Nguồn: tygiausd, btmc.vn, ${data.worldPrice.source}

⏰ ${new Date().toLocaleString('vi-VN')}
  `.trim();
}
