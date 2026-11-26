/**
 * AdminActivityDashboard — Admin-only Agent ID On-Chain Activity Dashboard.
 *
 * Displays verified, deduplicated on-chain interactions with participating
 * BNB Smart Chain contracts, fetched exclusively from GET /api/admin/agent-id-activity.
 *
 * Clearly distinguishes genuine on-chain contract logs from off-chain website visits.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

type SortBy = 'blockNumber' | 'timestamp' | 'address' | 'agentIdStatus';
type SortDir = 'asc' | 'desc';

interface ActivityRecord {
  serialNumber: number;
  address: string;
  agentIdVerified: boolean;
  agentIdHandle: string | null;
  agentIdStatus: 'Verified' | 'Not Verified' | 'Check Unavailable';
  contractAddress: string;
  txHash: string;
  blockNumber: number;
  timestamp: string;
}

interface ActivityResponse {
  items: ActivityRecord[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
  meta: {
    totalUniqueAddresses: number;
    verifiedCount: number;
    scannedFromBlock: number | null;
    scannedToBlock: number | null;
    participatingContracts: string[];
    rpcStatus: 'ok' | 'unavailable';
    rpcMessage: string | null;
    distinctionNote: string;
  };
}

function truncateHex(hex: string): string {
  if (hex.length <= 16) return hex;
  return `${hex.slice(0, 8)}…${hex.slice(-6)}`;
}

export function AdminActivityDashboard() {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('blockNumber');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [data, setData] = useState<ActivityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [refreshTick, setRefreshTick] = useState(0);

  const buildParams = useCallback(
    (format: 'json' | 'csv') =>
      new URLSearchParams({
        search: search.trim(),
        sortBy,
        sortDir,
        ...(format === 'json'
          ? { page: String(page), pageSize: String(pageSize) }
          : {}),
        format,
      }),
    [search, sortBy, sortDir, page, pageSize],
  );

  useEffect(() => {
    let cancelled = false;
    const params = buildParams('json');

    void (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/admin/agent-id-activity?${params.toString()}`, {
          credentials: 'include',
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `Request failed (${res.status})`);
        }
        const json = (await res.json()) as ActivityResponse;
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load on-chain activity.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [buildParams, refreshTick]);

  const handleRefresh = () => {
    setLoading(true);
    setError(null);
    setRefreshTick((t) => t + 1);
  };

  const handleSortToggle = (field: SortBy) => {
    setPage(1);
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams({
        search: search.trim(),
        sortBy,
        sortDir,
        format: 'csv',
      });
      const res = await fetch(`${API_BASE}/api/admin/agent-id-activity?${params.toString()}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error('Failed to export CSV.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'agent-id-activity.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  const meta = data?.meta;
  const items = data?.items ?? [];
  const pagination = data?.pagination ?? { page: 1, pageSize, totalItems: 0, totalPages: 1 };

  return (
    <section aria-labelledby="admin-activity-heading" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-[#0b1630] via-[#0a142a] to-[#071124] p-6 shadow-xl shadow-slate-950/50 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Admin Only · On-Chain Verified Activity
          </div>
          <h1
            id="admin-activity-heading"
            className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
          >
            Agent ID Activity Dashboard
          </h1>
          <p className="max-w-3xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            {meta?.distinctionNote ??
              'Displays genuine on-chain BNB Smart Chain contract interactions only. Off-chain website visits are excluded and never counted.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0b152d] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh RPC
          </button>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={exporting || loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Unique On-Chain Addresses
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-white">
            {meta?.totalUniqueAddresses ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Deduplicated by wallet address</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Verified Agent IDs
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-300">
            {meta?.verifiedCount ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Verified via HandleRegistry</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Scanned Block Range
          </p>
          <p className="mt-1.5 font-mono text-sm font-bold text-white">
            {meta?.scannedFromBlock !== null && meta?.scannedToBlock !== null && meta
              ? `${meta.scannedFromBlock.toLocaleString()} → ${meta.scannedToBlock.toLocaleString()}`
              : 'Unavailable'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">BNB Smart Chain (56)</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            RPC Verification Status
          </p>
          <p
            className={`mt-1.5 text-sm font-bold ${
              meta?.rpcStatus === 'ok' ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {meta?.rpcStatus === 'ok' ? 'Verified via BSC RPC' : 'RPC Unavailable'}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-400">
            {meta?.participatingContracts?.[0] ?? '—'}
          </p>
        </div>
      </div>

      {/* Error / RPC warning */}
      {(error || meta?.rpcStatus === 'unavailable') && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{error ?? meta?.rpcMessage}</span>
        </div>
      )}

      {/* Search & Controls */}
      <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] shadow-xl shadow-slate-950/50">
        <div className="flex flex-col gap-3 border-b border-slate-800 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by wallet, handle, contract, or tx hash..."
              aria-label="Filter on-chain activity"
              className="w-full rounded-xl border border-slate-700/80 bg-[#071024] py-2 pl-10 pr-3 text-xs text-white placeholder-slate-400 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300">
            <label htmlFor="activity-page-size">Rows:</label>
            <select
              id="activity-page-size"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-[#071024] px-2 py-1 text-xs text-white"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#081024] text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="py-3 pl-4 pr-2">#</th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSortToggle('address')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    Wallet Address
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSortToggle('agentIdStatus')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    Agent ID Status
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3">Contract</th>
                <th className="px-3 py-3">Transaction Hash</th>
                <th className="px-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSortToggle('blockNumber')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    Block
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 pr-4">
                  <button
                    type="button"
                    onClick={() => handleSortToggle('timestamp')}
                    className="inline-flex items-center gap-1 hover:text-white"
                  >
                    Timestamp (UTC)
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Querying verified BNB Smart Chain logs…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No verified on-chain interactions found in the scanned block range.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.address} className="hover:bg-slate-800/30">
                    <td className="py-3 pl-4 pr-2 font-mono text-slate-400">
                      {row.serialNumber}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-100" title={row.address}>
                      <a
                        href={`https://bscscan.com/address/${row.address}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-emerald-300"
                      >
                        {truncateHex(row.address)}
                        <ExternalLink className="h-3 w-3 text-slate-500" />
                      </a>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          row.agentIdStatus === 'Verified'
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : row.agentIdStatus === 'Check Unavailable'
                              ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                              : 'border-slate-700 bg-slate-800/80 text-slate-300'
                        }`}
                      >
                        {row.agentIdStatus}
                        {row.agentIdHandle ? ` (${row.agentIdHandle})` : ''}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-300" title={row.contractAddress}>
                      {truncateHex(row.contractAddress)}
                    </td>
                    <td className="px-3 py-3 font-mono text-emerald-300" title={row.txHash}>
                      <a
                        href={`https://bscscan.com/tx/${row.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:underline"
                      >
                        {truncateHex(row.txHash)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-200">
                      {row.blockNumber.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 pr-4 font-mono text-slate-300">
                      {row.timestamp}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-300">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.totalItems} unique addresses)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-700 bg-[#071024] px-3 py-1 font-semibold hover:border-slate-500 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
              className="rounded-lg border border-slate-700 bg-[#071024] px-3 py-1 font-semibold hover:border-slate-500 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
