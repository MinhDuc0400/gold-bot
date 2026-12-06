export interface VNBrandPrice {
  brand: 'SJC' | 'BTMC' | 'BTMH';
  label: string;
  buyPrice: number;  // VND/cây
  sellPrice: number; // VND/cây
}

export interface WorldGoldPrice {
  askPrice: number;    // USD/oz
  timestamp: Date;
  source: 'goldapi' | 'yahoo' | 'tradingview';
}

export interface GoldData {
  vnPrices: VNBrandPrice[]; // empty when all VN sources are unreachable
  worldPrice: {
    askPrice: number;  // USD/oz
    source: 'goldapi' | 'yahoo' | 'tradingview';
  };
  exchangeRate: number; // VND/USD
  timestamp: Date;
}
