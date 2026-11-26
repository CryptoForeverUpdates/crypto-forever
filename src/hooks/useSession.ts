/**
 * useSession — fetches the current server-side session on mount.
 *
 * Returns:
 *  - address:       connected wallet address (lowercase hex) or null
 *  - agentIdHandle: BNB Agent ID handle (e.g. "alice.ai") or null if unverified / RPC fail
 *  - isAdmin:       true if the wallet is on the server-side admin allowlist
 *  - loading:       true while the first fetch is in flight
 *
 * The hook never throws; network or auth errors resolve to the unauthenticated state.
 */

import { useCallback, useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export interface SessionState {
  address: string | null;
  agentIdHandle: string | null;
  isAdmin: boolean;
  loading: boolean;
}

const UNAUTHENTICATED: SessionState = {
  address: null,
  agentIdHandle: null,
  isAdmin: false,
  loading: false,
};

export function useSession(): SessionState & { refresh: () => void } {
  const [state, setState] = useState<SessionState>({ ...UNAUTHENTICATED, loading: true });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    fetch(`${API_BASE}/api/auth/session`, {
      credentials: 'include',
    })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          setState({ ...UNAUTHENTICATED });
          return;
        }
        const data = (await res.json()) as {
          address?: string;
          agentIdHandle?: string | null;
          isAdmin?: boolean;
        };
        setState({
          address: data.address ?? null,
          agentIdHandle: data.agentIdHandle ?? null,
          isAdmin: data.isAdmin ?? false,
          loading: false,
        });
      })
      .catch(() => {
        if (!cancelled) setState({ ...UNAUTHENTICATED });
      });

    return () => {
      cancelled = true;
    };
  }, [tick]);

  const refresh = useCallback(() => {
    // Reset to loading before triggering a new fetch
    setState((prev) => ({ ...prev, loading: true }));
    setTick((n) => n + 1);
  }, []);

  return { ...state, refresh };
}
