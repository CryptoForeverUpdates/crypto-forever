import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  RefreshCw,
  Search,
  Star,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  fetchLiveMarketCoins,
  getTopGainers,
  getTopLosers,
} from '../services/marketApi';
import type {
  MarketCoin,
  MarketFilter,
  SortDirection,
  SortField,
} from '../types/market';
import {
  formatCompactUsd,
  formatDateTime,
  formatSignedPercent,
  formatUsdPrice,
} from '../utils/formatters';
import { CoinAvatar } from './CoinAvatar';
import { CoinDetailModal } from './CoinDetailModal';
import { SparklineChart } from './SparklineChart';
import { PremiumBanner } from './PremiumBanner';
import type { UseWatchlistReturn } from '../hooks/useWatchlist';

const AUTO_REFRESH_MS = 60_000;

// ─── Watchlist star button ────────────────────────────────────────────────────

interface StarButtonProps {
  coin: MarketCoin;
  isSaved: boolean;
  pending: boolean;
  onToggle: (e: React.MouseEvent) => void;
}

function StarButton({ coin, isSaved, pending, onToggle }: StarButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={pending}
      aria-label={isSaved ? `Remove ${coin.name} from watchlist` : `Add ${coin.name} to watchlist`}
      className={`ml-1 shrink-0 rounded-lg p-1.5 transition disabled:opacity-50 ${
        isSaved
          ? 'text-emerald-400 hover:text-emerald-300'
          : 'text-slate-600 hover:text-slate-300'
      }`}
    >
      <Star className={`h-3.5 w-3.5 ${isSaved ? 'fill-emerald-400' : ''}`} />
    </button>
  );
}

interface MoverCardProps {
  title: string;
  subtitle: string;
  coins: MarketCoin[];
  variant: 'gainer' | 'loser';
  loading: boolean;
  onSelectCoin: (coinId: string) => void;
}

function MoverCard({
  title,
  subtitle,
  coins,
  variant,
  loading,
  onSelectCoin,
}: MoverCardProps) {
  const isGainer = variant === 'gainer';

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d]/95 p-5 shadow-lg shadow-slate-950/40">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
              isGainer
                ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30'
                : 'bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30'
            }`}
          >
            {isGainer ? (
              <TrendingUp className="h-4.5 w-4.5" />
            ) : (
              <TrendingDown className="h-4.5 w-4.5" />
            )}
          </div>
          <div>
            <h2 className="text-base font-bold text-white">{title}</h2>
            <p className="text-xs text-slate-400">{subtitle}</p>
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            isGainer
              ? 'bg-emerald-500/10 text-emerald-300'
              : 'bg-rose-500/10 text-rose-300'
          }`}
        >
          24h Movers
        </span>
      </div>

      {loading && coins.length === 0 ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-14 animate-pulse rounded-xl bg-slate-800/60"
            />
          ))}
        </div>
      ) : coins.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 py-8 text-center text-xs text-slate-400">
          No matching {isGainer ? 'gainers' : 'losers'} in current snapshot.
        </div>
      ) : (
        <div className="space-y-2">
          {coins.map((coin) => (
            <button
              key={coin.id}
              type="button"
              onClick={() => onSelectCoin(coin.id)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-800/70 bg-[#081024] px-3.5 py-2.5 text-left transition hover:border-emerald-500/40 hover:bg-[#0e1b38]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <CoinAvatar
                  src={coin.image}
                  name={coin.name}
                  symbol={coin.symbol}
                  sizeClass="h-8 w-8"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">
                    {coin.name}
                  </p>
                  <p className="text-xs font-medium text-slate-400">
                    {coin.symbol} · MCap {formatCompactUsd(coin.marketCap)}
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <p className="font-mono text-sm font-semibold tabular-nums text-white">
                  {formatUsdPrice(coin.currentPrice)}
                </p>
                <p
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isGainer ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatSignedPercent(coin.priceChangePercentage24h)}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface MarketSectionProps {
  /** Authenticated wallet address — undefined when no wallet session is active. */
  sessionAddress?: string;
  /** Watchlist hook result — no-ops when sessionAddress is absent. */
  watchlist: UseWatchlistReturn;
  /** Optional callback to navigate to the Research section from the hero CTA. */
  onExploreResearch?: () => void;
  /** Optional callback to navigate to `/premium` from the clickable Premium Banner. */
  onExplorePremium?: () => void;
}

export function MarketSection({
  sessionAddress,
  watchlist,
  onExploreResearch,
  onExplorePremium,
}: MarketSectionProps) {
  const [coins, setCoins] = useState<MarketCoin[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<MarketFilter>('all');
  const [sortField, setSortField] = useState<SortField>('market_cap');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [selectedCoinId, setSelectedCoinId] = useState<string | null>(null);
  /** Watchlist tab: 'all' | 'watchlist' */
  const [marketTab, setMarketTab] = useState<'all' | 'watchlist'>('all');
  /** Set of coinIds currently being toggled (for optimistic disable). */
  const [pendingStars, setPendingStars] = useState<Set<string>>(new Set());

  const activeControllerRef = useRef<AbortController | null>(null);
  const refreshInFlightRef = useRef(false);

  const applyMarketFetch = useCallback(async (signal?: AbortSignal) => {
    const result = await fetchLiveMarketCoins(signal);
    setCoins(result.coins);
    setLastUpdated(result.fetchedAt);
    setErrorMessage(null);
  }, []);

  const handleManualRefresh = useCallback(async () => {
    if (refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;

    setRefreshing(true);
    setErrorMessage(null);

    try {
      await applyMarketFetch(controller.signal);
    } catch (err) {
      if (!controller.signal.aborted) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to fetch live cryptocurrency prices right now.';
        setErrorMessage(message);
      }
    } finally {
      refreshInFlightRef.current = false;
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [applyMarketFetch]);

  useEffect(() => {
    const controller = new AbortController();
    activeControllerRef.current = controller;

    const runInitialFetch = async () => {
      try {
        await applyMarketFetch(controller.signal);
      } catch (err) {
        if (!controller.signal.aborted) {
          const message =
            err instanceof Error
              ? err.message
              : 'Unable to fetch live cryptocurrency prices right now.';
          setErrorMessage(message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void runInitialFetch();

    const intervalId = window.setInterval(() => {
      void handleManualRefresh();
    }, AUTO_REFRESH_MS);

    return () => {
      controller.abort();
      activeControllerRef.current?.abort();
      window.clearInterval(intervalId);
    };
  }, [applyMarketFetch, handleManualRefresh]);

  const topGainers = useMemo(() => getTopGainers(coins, 4), [coins]);
  const topLosers = useMemo(() => getTopLosers(coins, 4), [coins]);

  const marketSummary = useMemo(() => {
    const totalMarketCap = coins.reduce((sum, c) => sum + c.marketCap, 0);
    const totalVolume24h = coins.reduce((sum, c) => sum + c.totalVolume, 0);
    const leadGainer = topGainers[0] ?? null;
    const leadLoser = topLosers[0] ?? null;

    return {
      totalMarketCap,
      totalVolume24h,
      leadGainer,
      leadLoser,
    };
  }, [coins, topGainers, topLosers]);

  const filteredAndSortedCoins = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    // When watchlist tab is active, only show saved coins
    let list = marketTab === 'watchlist'
      ? coins.filter((c) => watchlist.watchlistIds.has(c.id))
      : coins;

    if (normalizedQuery) {
      list = list.filter(
        (coin) =>
          coin.name.toLowerCase().includes(normalizedQuery) ||
          coin.symbol.toLowerCase().includes(normalizedQuery),
      );
    }

    if (filter === 'gainers') {
      list = list.filter((coin) => coin.priceChangePercentage24h > 0);
    } else if (filter === 'losers') {
      list = list.filter((coin) => coin.priceChangePercentage24h < 0);
    }

    return [...list].sort((a, b) => {
      const valA =
        sortField === 'market_cap_rank'
          ? a.marketCapRank
          : sortField === 'market_cap'
            ? a.marketCap
            : sortField === 'current_price'
              ? a.currentPrice
              : a.priceChangePercentage24h;
      const valB =
        sortField === 'market_cap_rank'
          ? b.marketCapRank
          : sortField === 'market_cap'
            ? b.marketCap
            : sortField === 'current_price'
              ? b.currentPrice
              : b.priceChangePercentage24h;

      return sortDirection === 'desc' ? valB - valA : valA - valB;
    });
  }, [coins, searchQuery, filter, sortField, sortDirection, marketTab, watchlist.watchlistIds]);

  const selectedCoin = useMemo(
    () => coins.find((coin) => coin.id === selectedCoinId) ?? null,
    [coins, selectedCoinId],
  );

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'market_cap_rank' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />;
    }
    return sortDirection === 'desc' ? (
      <ArrowDown className="h-3.5 w-3.5 text-emerald-400" />
    ) : (
      <ArrowUp className="h-3.5 w-3.5 text-emerald-400" />
    );
  };

  const handleFilterClick = (nextFilter: MarketFilter) => {
    setFilter(nextFilter);
    if (nextFilter === 'gainers') {
      setSortField('price_change_percentage_24h');
      setSortDirection('desc');
    } else if (nextFilter === 'losers') {
      setSortField('price_change_percentage_24h');
      setSortDirection('asc');
    } else {
      setSortField('market_cap');
      setSortDirection('desc');
    }
  };

  /** Toggle a coin's saved state in the watchlist. */
  const handleStarToggle = useCallback(
    async (e: React.MouseEvent, coin: MarketCoin) => {
      e.stopPropagation(); // prevent row click → coin modal
      if (!sessionAddress || pendingStars.has(coin.id)) return;

      setPendingStars((prev) => new Set(prev).add(coin.id));
      try {
        if (watchlist.watchlistIds.has(coin.id)) {
          await watchlist.remove(coin.id);
        } else {
          await watchlist.add(coin.id, coin.symbol.toUpperCase(), coin.name);
        }
      } catch {
        // Error is surfaced via watchlist.error; no additional handling needed here
      } finally {
        setPendingStars((prev) => {
          const next = new Set(prev);
          next.delete(coin.id);
          return next;
        });
      }
    },
    [sessionAddress, watchlist, pendingStars],
  );

  const emptyMessage =
    marketTab === 'watchlist'
      ? sessionAddress
        ? 'No coins saved yet. Click ★ on any coin to add it to your watchlist.'
        : 'Connect your wallet to save coins to your watchlist.'
      : searchQuery.trim()
        ? `No cryptocurrencies match "${searchQuery.trim()}". Try searching another name or symbol.`
        : filter === 'gainers'
          ? 'No positive 24h gainers in the current market snapshot.'
          : filter === 'losers'
            ? 'No negative 24h losers in the current market snapshot.'
            : 'No cryptocurrency market data loaded yet.';

  return (
    <section aria-labelledby="market-heading" className="space-y-6">
      {/* Clickable Crypto Forever Premium Banner */}
      {onExplorePremium && (
        <PremiumBanner onExplorePremium={onExplorePremium} />
      )}

      {/* Homepage Hero Announcement */}
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-[#0d2042] via-[#0b1836] to-[#081329] p-5 shadow-xl shadow-slate-950/60 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-emerald-500/15 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-1.5">
            <h2 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Discover Crypto Intelligence with Agent ID
            </h2>
            <p className="text-sm leading-relaxed text-slate-200">
              Access curated Crypto Events, the latest Crypto News, and exclusive Research Briefings through Agent ID-powered membership.
            </p>
          </div>
          {onExploreResearch && (
            <button
              type="button"
              onClick={onExploreResearch}
              className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 md:self-center"
            >
              Explore Research
            </button>
          )}
        </div>
      </div>

      {/* Top Hero / Live Market Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0b1630] via-[#0a142a] to-[#071124] p-6 shadow-xl shadow-slate-950/50 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            Public Live Market · Free Access
          </div>
          <h1
            id="market-heading"
            className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
          >
            Live Cryptocurrency Market
          </h1>
          <p className="max-w-2xl text-sm text-slate-400">
            Track real-time asset prices, 24-hour momentum, market capitalization, top gainers, and top losers in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-slate-800 bg-[#060e20] px-3.5 py-2 text-xs">
            <p className="font-medium text-slate-300">
              {refreshing || loading
                ? 'Refreshing prices…'
                : errorMessage
                  ? 'Market data unavailable'
                  : 'Live market snapshot'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              {lastUpdated ? `Updated ${formatDateTime(lastUpdated)}` : 'Fetching snapshot'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Key Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Top 100 Market Cap
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
            {coins.length > 0 ? formatCompactUsd(marketSummary.totalMarketCap) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Across {coins.length || 100} tracked assets
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            24h Trading Volume
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
            {coins.length > 0 ? formatCompactUsd(marketSummary.totalVolume24h) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-400">Aggregated global spot liquidity</p>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            24h Top Gainer
          </p>
          {marketSummary.leadGainer ? (
            <>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <p className="truncate text-lg font-bold text-white">
                  {marketSummary.leadGainer.name}{' '}
                  <span className="text-xs font-semibold text-slate-400">
                    ({marketSummary.leadGainer.symbol})
                  </span>
                </p>
                <span className="font-mono text-base font-bold tabular-nums text-emerald-400">
                  {formatSignedPercent(marketSummary.leadGainer.priceChangePercentage24h)}
                </span>
              </div>
              <p className="mt-1 font-mono text-xs tabular-nums text-slate-400">
                Price: {formatUsdPrice(marketSummary.leadGainer.currentPrice)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-lg font-semibold text-slate-500">—</p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
            24h Top Loser
          </p>
          {marketSummary.leadLoser ? (
            <>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <p className="truncate text-lg font-bold text-white">
                  {marketSummary.leadLoser.name}{' '}
                  <span className="text-xs font-semibold text-slate-400">
                    ({marketSummary.leadLoser.symbol})
                  </span>
                </p>
                <span className="font-mono text-base font-bold tabular-nums text-rose-400">
                  {formatSignedPercent(marketSummary.leadLoser.priceChangePercentage24h)}
                </span>
              </div>
              <p className="mt-1 font-mono text-xs tabular-nums text-slate-400">
                Price: {formatUsdPrice(marketSummary.leadLoser.currentPrice)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-lg font-semibold text-slate-500">—</p>
          )}
        </div>
      </div>

      {/* API Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold">Live market API temporarily unreachable</p>
              <p className="text-xs text-rose-200/80">
                {errorMessage}. Public market endpoints may occasionally rate-limit bursts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            className="shrink-0 rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-400"
          >
            Retry Live Fetch
          </button>
        </div>
      )}

      {/* Top Gainers & Top Losers */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <MoverCard
          title="Top Gainers"
          subtitle="Strongest 24-hour positive performers"
          coins={topGainers}
          variant="gainer"
          loading={loading}
          onSelectCoin={setSelectedCoinId}
        />
        <MoverCard
          title="Top Losers"
          subtitle="Largest 24-hour pullbacks"
          coins={topLosers}
          variant="loser"
          loading={loading}
          onSelectCoin={setSelectedCoinId}
        />
      </div>

      {/* Search & Market Table Card */}
      <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d]/95 shadow-xl shadow-slate-950/40">
        {/* Watchlist / All Coins tabs (shown when wallet is connected) */}
        {sessionAddress && (
          <div className="flex items-center gap-1 border-b border-slate-800/60 px-4 pt-4 sm:px-5">
            {(['all', 'watchlist'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setMarketTab(tab)}
                className={`inline-flex items-center gap-1.5 rounded-t-lg px-4 py-2 text-xs font-semibold transition ${
                  marketTab === tab
                    ? 'border-b-2 border-emerald-400 text-emerald-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab === 'watchlist' && <Star className="h-3.5 w-3.5" />}
                {tab === 'all' ? 'All Coins' : `Watchlist (${watchlist.watchlistIds.size})`}
              </button>
            ))}
          </div>
        )}

        {/* Watchlist loading / error state */}
        {sessionAddress && marketTab === 'watchlist' && watchlist.error && (
          <div className="flex items-center justify-between gap-3 border-b border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{watchlist.error}</span>
            </div>
            <button
              type="button"
              onClick={watchlist.refresh}
              className="shrink-0 rounded-lg bg-rose-500 px-3 py-1 text-xs font-bold text-white hover:bg-rose-400"
            >
              Retry
            </button>
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-col gap-3 border-b border-slate-800/80 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All Coins' },
                { id: 'gainers', label: 'Top Gainers' },
                { id: 'losers', label: 'Top Losers' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleFilterClick(tab.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  filter === tab.id
                    ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/25'
                    : 'border border-slate-800 bg-[#071024] text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
            <span className="ml-1 text-xs font-medium text-slate-400">
              {filteredAndSortedCoins.length} shown
            </span>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search coin name or symbol (e.g. BTC)..."
              aria-label="Search cryptocurrencies by name or symbol"
              className="w-full rounded-xl border border-slate-700/80 bg-[#071024] py-2.5 pl-10 pr-9 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-800/80 bg-[#081024] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="py-3.5 pl-5 pr-3">
                  <button
                    type="button"
                    onClick={() => handleSort('market_cap_rank')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    #
                    {renderSortIcon('market_cap_rank')}
                  </button>
                </th>
                <th className="px-3 py-3.5">Coin</th>
                <th className="px-3 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('current_price')}
                    className="inline-flex items-center justify-end gap-1.5 hover:text-white"
                  >
                    Price
                    {renderSortIcon('current_price')}
                  </button>
                </th>
                <th className="px-3 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('price_change_percentage_24h')}
                    className="inline-flex items-center justify-end gap-1.5 hover:text-white"
                  >
                    24h Change
                    {renderSortIcon('price_change_percentage_24h')}
                  </button>
                </th>
                <th className="px-3 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('market_cap')}
                    className="inline-flex items-center justify-end gap-1.5 hover:text-white"
                  >
                    Market Cap
                    {renderSortIcon('market_cap')}
                  </button>
                </th>
                <th className="py-3.5 pl-3 pr-5 text-right">7d Trend</th>
                {sessionAddress && <th className="py-3.5 pr-3 text-center w-10" aria-label="Watchlist" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {loading && coins.length === 0 ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={sessionAddress ? 7 : 6} className="px-5 py-3.5">
                      <div className="h-9 animate-pulse rounded-lg bg-slate-800/50" />
                    </td>
                  </tr>
                ))
              ) : filteredAndSortedCoins.length === 0 ? (
                <tr>
                  <td
                    colSpan={sessionAddress ? 7 : 6}
                    className="px-6 py-12 text-center text-sm text-slate-400"
                  >
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                filteredAndSortedCoins.map((coin) => {
                  const isPositive = coin.priceChangePercentage24h >= 0;
                  const isSaved = watchlist.watchlistIds.has(coin.id);
                  const isPending = pendingStars.has(coin.id);
                  return (
                    <tr
                      key={coin.id}
                      onClick={() => setSelectedCoinId(coin.id)}
                      className="cursor-pointer transition hover:bg-[#101f40]/80"
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono text-xs font-medium text-slate-400">
                        {coin.marketCapRank}
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-3">
                          <CoinAvatar
                            src={coin.image}
                            name={coin.name}
                            symbol={coin.symbol}
                          />
                          <div>
                            <p className="font-semibold text-white">
                              {coin.name}
                            </p>
                            <span className="inline-block rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-300">
                              {coin.symbol}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono font-semibold tabular-nums text-white">
                        {formatUsdPrice(coin.currentPrice)}
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${
                            isPositive
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {isPositive ? (
                            <TrendingUp className="h-3 w-3" />
                          ) : (
                            <TrendingDown className="h-3 w-3" />
                          )}
                          {formatSignedPercent(coin.priceChangePercentage24h)}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-slate-200 tabular-nums">
                        {formatCompactUsd(coin.marketCap)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5">
                        <div className="flex justify-end">
                          <SparklineChart
                            points={coin.sparkline7d}
                            positive={isPositive}
                          />
                        </div>
                      </td>
                      {sessionAddress && (
                        <td className="py-3.5 pr-3 text-center">
                          <StarButton
                            coin={coin}
                            isSaved={isSaved}
                            pending={isPending}
                            onToggle={(e) => { void handleStarToggle(e, coin); }}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="divide-y divide-slate-800/70 md:hidden">
          {loading && coins.length === 0 ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-20 animate-pulse rounded-xl bg-slate-800/50"
                />
              ))}
            </div>
          ) : filteredAndSortedCoins.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              {emptyMessage}
            </div>
          ) : (
            filteredAndSortedCoins.map((coin) => {
              const isPositive = coin.priceChangePercentage24h >= 0;
              const isSaved = watchlist.watchlistIds.has(coin.id);
              const isPending = pendingStars.has(coin.id);
              return (
                <div
                  key={coin.id}
                  className="flex w-full items-center gap-2 p-4 transition hover:bg-[#101f40]/70"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCoinId(coin.id)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                  >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-7 shrink-0 font-mono text-xs text-slate-500">
                      #{coin.marketCapRank}
                    </span>
                    <CoinAvatar
                      src={coin.image}
                      name={coin.name}
                      symbol={coin.symbol}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {coin.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {coin.symbol} · MCap {formatCompactUsd(coin.marketCap)}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-mono text-sm font-semibold tabular-nums text-white">
                      {formatUsdPrice(coin.currentPrice)}
                    </p>
                    <p
                      className={`mt-0.5 font-mono text-xs font-semibold tabular-nums ${
                        isPositive ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatSignedPercent(coin.priceChangePercentage24h)}
                    </p>
                  </div>
                  </button>
                  {sessionAddress && (
                    <StarButton
                      coin={coin}
                      isSaved={isSaved}
                      pending={isPending}
                      onToggle={(e) => { void handleStarToggle(e, coin); }}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <CoinDetailModal
        coin={selectedCoin}
        onClose={() => setSelectedCoinId(null)}
      />
    </section>
  );
}
