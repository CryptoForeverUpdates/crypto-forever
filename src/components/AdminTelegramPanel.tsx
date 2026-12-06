/**
 * AdminTelegramPanel — Admin-only Telegram Channel CMS sync status & log viewer.
 * Fetches exclusively from GET /api/admin/telegram/status (server-side admin auth).
 */
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Send } from 'lucide-react';
import { formatDateTime } from '../utils/formatters';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

interface TelegramSyncLog {
  id: number;
  update_id: number | null;
  chat_id: string | null;
  message_id: number | null;
  event_type: string;
  outcome: string;
  detail: string | null;
  created_at: string;
}

interface TelegramSyncStatus {
  webhookConfigured: boolean;
  allowedChannelConfigured: boolean;
  mediaProxyConfigured: boolean;
  totalTelegramPosts: number;
  publishedTelegramPosts: number;
  deletedTelegramPosts: number;
  lastSyncAt: string | null;
  recentLogs: TelegramSyncLog[];
}

export function AdminTelegramPanel() {
  const [status, setStatus] = useState<TelegramSyncStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/admin/telegram/status`, {
          credentials: 'include',
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `Failed to load Telegram sync status (${res.status}).`);
        }
        const data = (await res.json()) as TelegramSyncStatus;
        if (!cancelled) {
          setStatus(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load Telegram sync status.');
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
  }, [refreshTick]);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setError(null);
    setRefreshTick((n) => n + 1);
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
            <Send className="h-3.5 w-3.5" />
            Telegram Channel CMS
          </div>
          <h2 className="mt-1 text-lg font-bold text-white">Synchronization Status &amp; Logs</h2>
          <p className="text-xs text-slate-400">
            Monitors authorized channel post synchronization, retries, and rejected webhook requests.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-700 bg-[#071024] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400/50 hover:text-sky-200 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Status
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {status && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Webhook Config
              </p>
              <p
                className={`mt-2 inline-flex items-center gap-1.5 text-sm font-bold ${
                  status.webhookConfigured && status.allowedChannelConfigured
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                {status.webhookConfigured && status.allowedChannelConfigured
                  ? 'Configured'
                  : 'Incomplete Env'}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Media proxy: {status.mediaProxyConfigured ? 'Enabled' : 'Token unset'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Published Telegram Posts
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-emerald-300">
                {status.publishedTelegramPosts}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Total tracked: {status.totalTelegramPosts}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Deleted / Tombstoned
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-200">
                {status.deletedTelegramPosts}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">Protected against replay</p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Last Sync
              </p>
              <p className="mt-2 text-sm font-bold text-white">
                {status.lastSyncAt ? formatDateTime(status.lastSyncAt) : 'No sync events yet'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5">
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-200">
              Recent Webhook Logs
            </h3>
            {status.recentLogs.length === 0 ? (
              <p className="text-xs text-slate-400">No Telegram webhook activity recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="py-2 pr-3">Outcome</th>
                      <th className="py-2 pr-3">Event</th>
                      <th className="py-2 pr-3">Msg ID</th>
                      <th className="py-2 pr-3">Detail</th>
                      <th className="py-2">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {status.recentLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-900/40">
                        <td className="whitespace-nowrap py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              log.outcome === 'success'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : log.outcome === 'ignored'
                                  ? 'bg-slate-700 text-slate-300'
                                  : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {log.outcome}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-slate-200">
                          {log.event_type}
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-slate-400">
                          {log.message_id ?? '—'}
                        </td>
                        <td className="max-w-xs truncate py-2.5 pr-3 text-slate-300">
                          {log.detail ?? '—'}
                        </td>
                        <td className="whitespace-nowrap py-2.5 text-slate-400">
                          {formatDateTime(log.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
