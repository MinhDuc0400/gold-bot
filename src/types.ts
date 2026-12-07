export interface VNBrandPrice {
  brand: 'SJC' | 'BTMC' | 'BTMH' | 'DOJI' | 'PHUQUY' | 'MIHONG';
  label: string;
  buyPrice: number;  // VND/cây
  sellPrice: number; // VND/cây
}

export interface WorldQuote {
  label: string;           // e.g. "GoldAPI", "Binance XAUUSDT"
  price: number;           // per troy oz
  quote: 'USD' | 'USDT';
}

export interface P2PRate {
  label: string;           // e.g. "Binance P2P"
  buy: number;             // VND you pay to buy 1 USDT
  sell: number;            // VND you receive selling 1 USDT
}

export interface FxRate {
  buy: number;             // VND you pay to buy 1 USD
  sell: number;            // VND you receive selling 1 USD
}

export interface GoldData {
  vnPrices: VNBrandPrice[];   // empty when all VN sources are unreachable
  worldQuotes: WorldQuote[];  // ordered by priority, first is the reference
  exchangeRate: number;       // VND/USD (Vietcombank)
  p2pRates: P2PRate[];        // USDT/VND P2P, may be empty
  blackMarket?: FxRate;       // USD/VND black market (chợ đen), optional
  timestamp: Date;
}
