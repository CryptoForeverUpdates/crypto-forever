import type {
  MarketCoin,
  MarketFetchResult,
} from '../types/market';

const COINGECKO_URL =
  'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h';

const COINPAPRIKA_URL = 'https://api.coinpaprika.com/v1/tickers?quotes=USD';

const REQUEST_TIMEOUT_MS = 12_000;

interface CoinGeckoMarketRow {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  price_change_percentage_24h: number | null;
  total_volume: number | null;
  high_24h: number | null;
  low_24h: number | null;
  sparkline_in_7d?: {
    price?: number[];
  };
}

interface CoinPaprikaTickerRow {
  id: string;
  name: string;
  symbol: string;
  rank: number;
  quotes?: {
    USD?: {
      price?: number;
      volume_24h?: number;
      market_cap?: number;
      percent_change_24h?: number;
    };
  };
}

function finiteOrZero(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function downsampleSparkline(points: number[] | undefined, targetCount = 24): number[] {
  if (!points || points.length === 0) return [];
  const valid = points.filter((p) => typeof p === 'number' && Number.isFinite(p));
  if (valid.length <= targetCount) return valid;

  const step = valid.length / targetCount;
  const sampled: number[] = [];
  for (let i = 0; i < targetCount; i += 1) {
    sampled.push(valid[Math.floor(i * step)]);
  }
  return sampled;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  providerLabel: string,
  callerSignal?: AbortSignal,
): Promise<T> {
  const timeoutController = new AbortController();
  const timeoutId = window.setTimeout(() => {
    timeoutController.abort();
  }, REQUEST_TIMEOUT_MS);

  const forwardAbort = () => timeoutController.abort();
  if (callerSignal) {
    if (callerSignal.aborted) {
      timeoutController.abort();
    } else {
      callerSignal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: timeoutController.signal,
    });

    if (!response.ok) {
      throw new Error(`${providerLabel} responded with HTTP ${response.status}`);
    }

    return (await response.json()) as T;
  } catch (err) {
    if (callerSignal?.aborted) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`${providerLabel} request timed out`);
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
    callerSignal?.removeEventListener('abort', forwardAbort);
  }
}

async function fetchFromCoinGecko(signal?: AbortSignal): Promise<MarketCoin[]> {
  const rows = await fetchJsonWithTimeout<CoinGeckoMarketRow[]>(
    COINGECKO_URL,
    'CoinGecko',
    signal,
  );

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('CoinGecko returned an empty market dataset');
  }

  return rows.map((row, index) => ({
    id: String(row.id || `cg-${index}`),
    symbol: String(row.symbol || '').toUpperCase(),
    name: String(row.name || 'Unknown'),
    image: typeof row.image === 'string' ? row.image : '',
    currentPrice: finiteOrZero(row.current_price),
    marketCap: finiteOrZero(row.market_cap),
    marketCapRank: finiteOrNull(row.market_cap_rank) ?? index + 1,
    priceChangePercentage24h: finiteOrZero(row.price_change_percentage_24h),
    totalVolume: finiteOrZero(row.total_volume),
    high24h: finiteOrNull(row.high_24h),
    low24h: finiteOrNull(row.low_24h),
    sparkline7d: downsampleSparkline(row.sparkline_in_7d?.price),
  }));
}

async function fetchFromCoinPaprika(signal?: AbortSignal): Promise<MarketCoin[]> {
  const rows = await fetchJsonWithTimeout<CoinPaprikaTickerRow[]>(
    COINPAPRIKA_URL,
    'CoinPaprika',
    signal,
  );

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('CoinPaprika returned an empty market dataset');
  }

  return rows
    .filter((row) => finiteOrZero(row.quotes?.USD?.market_cap) > 0 && row.rank > 0)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 100)
    .map((row) => {
      const usd = row.quotes?.USD;
      return {
        id: String(row.id),
        symbol: String(row.symbol || '').toUpperCase(),
        name: String(row.name || 'Unknown'),
        image: '',
        currentPrice: finiteOrZero(usd?.price),
        marketCap: finiteOrZero(usd?.market_cap),
        marketCapRank: row.rank,
        priceChangePercentage24h: finiteOrZero(usd?.percent_change_24h),
        totalVolume: finiteOrZero(usd?.volume_24h),
        high24h: null,
        low24h: null,
        sparkline7d: [],
      };
    });
}

/**
 * Fetches live cryptocurrency market data using public APIs (CoinGecko primary, CoinPaprika fallback).
 */
export async function fetchLiveMarketCoins(
  signal?: AbortSignal,
): Promise<MarketFetchResult> {
  try {
    const coins = await fetchFromCoinGecko(signal);
    return {
      coins,
      provider: 'CoinGecko',
      fetchedAt: new Date().toISOString(),
    };
  } catch (primaryError) {
    if (signal?.aborted) {
      throw primaryError;
    }

    const coins = await fetchFromCoinPaprika(signal);
    return {
      coins,
      provider: 'CoinPaprika',
      fetchedAt: new Date().toISOString(),
    };
  }
}

export function getTopGainers(coins: MarketCoin[], limit = 4): MarketCoin[] {
  return [...coins]
    .filter((coin) => coin.priceChangePercentage24h > 0)
    .sort((a, b) => b.priceChangePercentage24h - a.priceChangePercentage24h)
    .slice(0, limit);
}

export function getTopLosers(coins: MarketCoin[], limit = 4): MarketCoin[] {
  return [...coins]
    .filter((coin) => coin.priceChangePercentage24h < 0)
    .sort((a, b) => a.priceChangePercentage24h - b.priceChangePercentage24h)
    .slice(0, limit);
}
