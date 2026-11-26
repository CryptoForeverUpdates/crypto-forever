import { useEffect } from 'react';
import { TrendingDown, TrendingUp, X } from 'lucide-react';
import type { MarketCoin } from '../types/market';
import {
  formatCompactUsd,
  formatSignedPercent,
  formatUsdPrice,
} from '../utils/formatters';
import { CoinAvatar } from './CoinAvatar';
import { SparklineChart } from './SparklineChart';

interface CoinDetailModalProps {
  coin: MarketCoin | null;
  onClose: () => void;
}

export function CoinDetailModal({ coin, onClose }: CoinDetailModalProps) {
  useEffect(() => {
    if (!coin) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [coin, onClose]);

  if (!coin) return null;

  const isPositive = coin.priceChangePercentage24h >= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="coin-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-700/70 bg-[#0b152d] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <CoinAvatar
              src={coin.image}
              name={coin.name}
              symbol={coin.symbol}
              sizeClass="h-12 w-12"
            />
            <div>
              <div className="flex items-center gap-2">
                <h3
                  id="coin-detail-title"
                  className="text-xl font-bold text-white"
                >
                  {coin.name}
                </h3>
                <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs font-semibold text-slate-300">
                  {coin.symbol}
                </span>
              </div>
              <p className="mt-0.5 text-xs font-medium text-slate-400">
                Market Cap Rank #{coin.marketCapRank}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close coin details"
            className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 text-slate-400 hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-800 bg-[#071024] p-4">
          <div>
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Current Price (USD)
            </span>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-white sm:text-3xl">
              {formatUsdPrice(coin.currentPrice)}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-sm font-semibold tabular-nums ${
              isPositive
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30'
            }`}
          >
            {isPositive ? (
              <TrendingUp className="h-4 w-4" />
            ) : (
              <TrendingDown className="h-4 w-4" />
            )}
            {formatSignedPercent(coin.priceChangePercentage24h)} (24h)
          </span>
        </div>

        {coin.sparkline7d.length >= 2 && (
          <div className="mt-4 rounded-xl border border-slate-800 bg-[#071024] p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-400">
              <span>7-Day Price Trend</span>
              <span className={isPositive ? 'text-emerald-300' : 'text-rose-300'}>
                Live Sparkline
              </span>
            </div>
            <div className="flex justify-center overflow-hidden">
              <SparklineChart
                points={coin.sparkline7d}
                positive={isPositive}
                width={380}
                height={76}
              />
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-800 bg-[#071024] p-3.5">
            <p className="text-xs font-medium text-slate-400">Market Cap</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
              {formatCompactUsd(coin.marketCap)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#071024] p-3.5">
            <p className="text-xs font-medium text-slate-400">24h Volume</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
              {formatCompactUsd(coin.totalVolume)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#071024] p-3.5">
            <p className="text-xs font-medium text-slate-400">24h High</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-300">
              {coin.high24h !== null ? formatUsdPrice(coin.high24h) : 'N/A'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#071024] p-3.5">
            <p className="text-xs font-medium text-slate-400">24h Low</p>
            <p className="mt-1 font-mono text-base font-semibold tabular-nums text-rose-300">
              {coin.low24h !== null ? formatUsdPrice(coin.low24h) : 'N/A'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
