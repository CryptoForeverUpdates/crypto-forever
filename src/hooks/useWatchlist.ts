/**
 * useWatchlist — personal coin watchlist for authenticated wallet sessions.
 *
 * Security:
 *   - Makes NO network requests when sessionAddress is undefined/null.
 *     Demo mode (no wallet) never touches watchlist endpoints.
 *   - Owner address is determined by the server session cookie — never sent
 *     by the client. The backend rejects any unauthenticated call with 401.
 *   - Resets to empty state immediately when sessionAddress is cleared
 *     (logout, disconnect, account switch) preventing stale data display.
 *
 * Usage:
 *   const watchlist = useWatchlist(session.address ?? undefined);
 *   watchlist.watchlistIds  // Set<string> of saved coin IDs
 *   watchlist.add(coinId, symbol, name)
 *   watchlist.remove(coinId)
 *   watchlist.loading / watchlist.error
 */

import { useCallback, useEffect, useReducer } from 'react';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

// ─── Types ───────────────────────────────────────────────────────────────────

interface WatchlistEntry {
  coinId: string;
  coinSymbol: string;
  coinName: string;
  addedAt: number;
}

interface WatchlistApiResponse {
  watchlist: WatchlistEntry[];
}

export interface UseWatchlistReturn {
  /** Set of saved coin IDs for quick O(1) lookup in UI. */
  watchlistIds: Set<string>;
  /** Full ordered list (most recently added first) for the Watchlist panel. */
  watchlistEntries: WatchlistEntry[];
  loading: boolean;
  error: string | null;
  add: (coinId: string, coinSymbol: string, coinName: string) => Promise<void>;
  remove: (coinId: string) => Promise<void>;
  refresh: () => void;
}

// ─── Reducer ─────────────────────────────────────────────────────────────────

type WatchlistAction =
  | { type: 'fetch_start' }
  | { type: 'fetch_success'; entries: WatchlistEntry[] }
  | { type: 'fetch_error'; message: string }
  | { type: 'reset' }
  | { type: 'tick' };

interface WatchlistState {
  entries: WatchlistEntry[];
  loading: boolean;
  error: string | null;
  tick: number;
}

function reducer(state: WatchlistState, action: WatchlistAction): WatchlistState {
  switch (action.type) {
    case 'fetch_start':
      return { ...state, loading: true, error: null };
    case 'fetch_success':
      return { entries: action.entries, loading: false, error: null, tick: state.tick };
    case 'fetch_error':
      return { ...state, loading: false, error: action.message };
    case 'reset':
      return { entries: [], loading: false, error: null, tick: state.tick };
    case 'tick':
      return { ...state, loading: true, error: null, tick: state.tick + 1 };
  }
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useWatchlist(sessionAddress: string | undefined): UseWatchlistReturn {
  const [state, dispatch] = useReducer(reducer, {
    entries: [],
    loading: false,
    error: null,
    tick: 0,
  });

  const refresh = useCallback(() => dispatch({ type: 'tick' }), []);

  // ── Reset immediately when session is lost ──────────────────────────────
  // This clears the visible watchlist the moment the wallet disconnects,
  // logs out, or switches accounts — before any new fetch settles.
  useEffect(() => {
    if (!sessionAddress) {
      dispatch({ type: 'reset' });
    }
  }, [sessionAddress]);

  // ── Fetch watchlist from backend ────────────────────────────────────────
  useEffect(() => {
    // Guard: never fetch without an authenticated session.
    if (!sessionAddress) return;

    let cancelled = false;
    const controller = new AbortController();
    dispatch({ type: 'fetch_start' });

    fetch(`${API_BASE}/api/watchlist`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          const message =
            res.status === 401
              ? 'Session expired. Please sign in again.'
              : (body.error ?? `Could not load watchlist (${res.status}).`);
          dispatch({ type: 'fetch_error', message });
          return;
        }
        const data = (await res.json()) as WatchlistApiResponse;
        dispatch({ type: 'fetch_success', entries: data.watchlist });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        dispatch({ type: 'fetch_error', message: 'Could not reach server. Check your connection.' });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
    // Re-fetch when session address changes or tick is incremented by refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionAddress, state.tick]);

  // ── Add a coin ──────────────────────────────────────────────────────────
  const add = useCallback(
    async (coinId: string, coinSymbol: string, coinName: string): Promise<void> => {
      if (!sessionAddress) return;

      const res = await fetch(`${API_BASE}/api/watchlist`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coinId, coinSymbol, coinName }),
      });

      if (!res.ok && res.status !== 409) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? 'Failed to add coin to watchlist.');
      }

      refresh();
    },
    [sessionAddress, refresh],
  );

  // ── Remove a coin ───────────────────────────────────────────────────────
  const remove = useCallback(
    async (coinId: string): Promise<void> => {
      if (!sessionAddress) return;

      const res = await fetch(`${API_BASE}/api/watchlist/${encodeURIComponent(coinId)}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!res.ok && res.status !== 404 && res.status !== 204) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? 'Failed to remove coin from watchlist.');
      }

      refresh();
    },
    [sessionAddress, refresh],
  );

  const watchlistIds = new Set(state.entries.map((e) => e.coinId));

  return {
    watchlistIds,
    watchlistEntries: state.entries,
    loading: state.loading,
    error: state.error,
    add,
    remove,
    refresh,
  };
}
