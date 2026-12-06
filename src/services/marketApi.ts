import type {
  MarketCoin,
  MarketFetchResult,
} from '../types/market';
import { sanitizeExternalUrl } from '../utils/urlSafety';

/**
 * Market API integration (free public tiers):
 *
 * Primary: CoinGecko `/coins/markets` with per-page pagination (100 coins/page,
 * capped at MAX_PAGES = 5 -> max 500 coins) so each initial load or "Load More"
 * sends only 1 HTTP request within free-tier limits (~10-30 req/min).
 *
 * Fallback: CoinPaprika `/v1/tickers?quotes=USD` (cached 60s in memory so
 * pagination/load-more does not hammer the endpoint), capped at 500 top ranked
 * assets, with valid CoinPaprika static logo URLs (`static.coinpaprika.com`).
 */

const COINGECKO_BASE =
  'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&sparkline=true&price_change_percentage=24h';

const COINPAPRIKA_URL = 'https://api.coinpaprika.com/v1/tickers?quotes=USD';

const REQUEST_TIMEOUT_MS = 12_000;
export const MARKET_PAGE_SIZE = 100;
export const MAX_MARKET_PAGES = 5;
export const MAX_MARKET_COINS = MARKET_PAGE_SIZE * MAX_MARKET_PAGES;
const COINPAPRIKA_CACHE_TTL_MS = 60_000;

export class MarketRateLimitError extends Error {
  constructor(providerLabel: string) {
    super(`${providerLabel} rate limit reached (HTTP 429). Please wait a moment and try again.`);
    this.name = 'MarketRateLimitError';
  }
}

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

let coinPaprikaCache: { coins: MarketCoin[]; fetchedAtMs: number } | null = null;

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

    if (response.status === 429) {
      throw new MarketRateLimitError(providerLabel);
    }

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

function mapCoinGeckoRow(row: CoinGeckoMarketRow, index: number): MarketCoin {
  const safeImage = typeof row.image === 'string' ? sanitizeExternalUrl(row.image) : '';
  return {
    id: String(row.id || `cg-${index}`),
    symbol: String(row.symbol || '').toUpperCase(),
    name: String(row.name || 'Unknown'),
    image: safeImage,
    currentPrice: finiteOrZero(row.current_price),
    marketCap: finiteOrZero(row.market_cap),
    marketCapRank: finiteOrNull(row.market_cap_rank) ?? index + 1,
    priceChangePercentage24h: finiteOrZero(row.price_change_percentage_24h),
    totalVolume: finiteOrZero(row.total_volume),
    high24h: finiteOrNull(row.high_24h),
    low24h: finiteOrNull(row.low_24h),
    sparkline7d: downsampleSparkline(row.sparkline_in_7d?.price),
  };
}

async function fetchCoinGeckoPage(
  page: number,
  signal?: AbortSignal,
): Promise<{ coins: MarketCoin[]; hasMore: boolean }> {
  const url = `${COINGECKO_BASE}&per_page=${MARKET_PAGE_SIZE}&page=${page}`;
  const rows = await fetchJsonWithTimeout<CoinGeckoMarketRow[]>(url, 'CoinGecko', signal);

  if (!Array.isArray(rows) || rows.length === 0) {
    if (page === 1) {
      throw new Error('CoinGecko returned an empty market dataset');
    }
    return { coins: [], hasMore: false };
  }

  const offset = (page - 1) * MARKET_PAGE_SIZE;
  const coins = rows.map((row, i) => mapCoinGeckoRow(row, offset + i));
  const hasMore = rows.length === MARKET_PAGE_SIZE && page < MAX_MARKET_PAGES;

  return { coins, hasMore };
}

function buildCoinPaprikaLogoUrl(coinId: string): string {
  const trimmed = coinId.trim();
  if (!trimmed) return '';
  return sanitizeExternalUrl(`https://static.coinpaprika.com/coin/${encodeURIComponent(trimmed)}/logo.png`);
}

async function fetchCoinPaprikaDataset(
  forceRefresh: boolean,
  signal?: AbortSignal,
): Promise<MarketCoin[]> {
  if (
    !forceRefresh &&
    coinPaprikaCache &&
    Date.now() - coinPaprikaCache.fetchedAtMs < COINPAPRIKA_CACHE_TTL_MS
  ) {
    return coinPaprikaCache.coins;
  }

  const rows = await fetchJsonWithTimeout<CoinPaprikaTickerRow[]>(
    COINPAPRIKA_URL,
    'CoinPaprika',
    signal,
  );

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('CoinPaprika returned an empty market dataset');
  }

  const mapped = rows
    .filter((row) => finiteOrZero(row.quotes?.USD?.market_cap) > 0 && row.rank > 0)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MAX_MARKET_COINS)
    .map((row) => {
      const usd = row.quotes?.USD;
      const id = String(row.id);
      return {
        id,
        symbol: String(row.symbol || '').toUpperCase(),
        name: String(row.name || 'Unknown'),
        image: buildCoinPaprikaLogoUrl(id),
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

  if (mapped.length === 0) {
    throw new Error('CoinPaprika returned no ranked USD market pairs');
  }

  coinPaprikaCache = { coins: mapped, fetchedAtMs: Date.now() };
  return mapped;
}

async function fetchCoinPaprikaPage(
  page: number,
  forceRefresh: boolean,
  signal?: AbortSignal,
): Promise<{ coins: MarketCoin[]; hasMore: boolean }> {
  const all = await fetchCoinPaprikaDataset(forceRefresh, signal);
  const start = (page - 1) * MARKET_PAGE_SIZE;
  const end = start + MARKET_PAGE_SIZE;
  const slice = all.slice(start, end);
  return {
    coins: slice,
    hasMore: end < all.length && page < MAX_MARKET_PAGES,
  };
}

/**
 * Fetches one page (100 coins) of live cryptocurrency market data within free API limits.
 * Primary: CoinGecko (sparklines + official image URLs).
 * Fallback: CoinPaprika (static.coinpaprika.com logo URLs, capped at 500 coins).
 */
export async function fetchMarketPage(
  page = 1,
  signal?: AbortSignal,
  options?: { forceRefreshFallback?: boolean },
): Promise<MarketFetchResult> {
  const safePage = Math.max(1, Math.min(MAX_MARKET_PAGES, Math.floor(page)));

  try {
    const { coins, hasMore } = await fetchCoinGeckoPage(safePage, signal);
    return {
      coins,
      provider: 'CoinGecko',
      fetchedAt: new Date().toISOString(),
      page: safePage,
      hasMore,
      maxCoins: MAX_MARKET_COINS,
      rateLimited: false,
    };
  } catch (primaryError) {
    if (signal?.aborted) {
      throw primaryError;
    }

    const primaryRateLimited = primaryError instanceof MarketRateLimitError;

    try {
      const { coins, hasMore } = await fetchCoinPaprikaPage(
        safePage,
        Boolean(options?.forceRefreshFallback || safePage === 1),
        signal,
      );
      return {
        coins,
        provider: 'CoinPaprika',
        fetchedAt: new Date().toISOString(),
        page: safePage,
        hasMore,
        maxCoins: MAX_MARKET_COINS,
        rateLimited: primaryRateLimited,
      };
    } catch (fallbackError) {
      if (signal?.aborted) {
        throw fallbackError;
      }
      if (primaryRateLimited) {
        throw primaryError;
      }
      throw fallbackError;
    }
  }
}

export async function fetchLiveMarketCoins(
  signal?: AbortSignal,
): Promise<MarketFetchResult> {
  return fetchMarketPage(1, signal, { forceRefreshFallback: true });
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
