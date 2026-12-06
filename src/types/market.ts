export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  currentPrice: number;
  marketCap: number;
  marketCapRank: number;
  priceChangePercentage24h: number;
  totalVolume: number;
  high24h: number | null;
  low24h: number | null;
  sparkline7d: number[];
}

export type MarketFilter = 'all' | 'gainers' | 'losers';

export type SortField =
  | 'market_cap_rank'
  | 'market_cap'
  | 'current_price'
  | 'price_change_percentage_24h';

export type SortDirection = 'asc' | 'desc';

export type MarketDataProvider = 'CoinGecko' | 'CoinPaprika';

export interface MarketFetchResult {
  coins: MarketCoin[];
  provider: MarketDataProvider;
  fetchedAt: string;
  page: number;
  hasMore: boolean;
  maxCoins: number;
  rateLimited?: boolean;
}
