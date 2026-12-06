/**
 * useSession — fetches the current server-side session on mount.
 *
 * Returns:
 *  - address:             connected wallet address (lowercase hex) or null
 *  - agentIdHandle:       BNB Agent ID handle (e.g. "alice.ai") or null if unverified / RPC fail
 *  - agentIdStatus:       'pending' | 'verified' | 'unverified' | 'unavailable'
 *  - sessionUnavailable:  true when backend session endpoint failed / unreachable
 *  - isAdmin:             true if the wallet is on the server-side admin allowlist
 *  - loading:             true while the first fetch is in flight
 *
 * The hook never throws; network or auth errors resolve safely (fail-closed).
 */

import { useCallback, useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export type AgentIdStatus = 'pending' | 'verified' | 'unverified' | 'unavailable';

export interface SessionState {
  address: string | null;
  agentIdHandle: string | null;
  agentIdStatus: AgentIdStatus;
  sessionUnavailable: boolean;
  isAdmin: boolean;
  loading: boolean;
}

const UNAUTHENTICATED: SessionState = {
  address: null,
  agentIdHandle: null,
  agentIdStatus: 'unverified',
  sessionUnavailable: false,
  isAdmin: false,
  loading: false,
};

function parseAgentIdStatus(raw: unknown, handle: string | null): AgentIdStatus {
  if (raw === 'verified' || raw === 'unverified' || raw === 'unavailable') return raw;
  return handle ? 'verified' : 'unverified';
}

export function useSession(): SessionState & { refresh: () => void } {
  const [state, setState] = useState<SessionState>({
    ...UNAUTHENTICATED,
    agentIdStatus: 'pending',
    loading: true,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    fetch(`${API_BASE}/api/auth/session`, {
      credentials: 'include',
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setState({ ...UNAUTHENTICATED });
          return;
        }
        if (!res.ok) {
          setState({
            ...UNAUTHENTICATED,
            agentIdStatus: 'unavailable',
            sessionUnavailable: true,
          });
          return;
        }
        const data = (await res.json()) as {
          address?: string;
          agentIdHandle?: string | null;
          agentIdStatus?: string;
          isAdmin?: boolean;
        };
        const handle = data.agentIdHandle ?? null;
        setState({
          address: data.address ?? null,
          agentIdHandle: handle,
          agentIdStatus: parseAgentIdStatus(data.agentIdStatus, handle),
          sessionUnavailable: false,
          isAdmin: data.isAdmin ?? false,
          loading: false,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setState({
            ...UNAUTHENTICATED,
            agentIdStatus: 'unavailable',
            sessionUnavailable: true,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tick]);

  const refresh = useCallback(() => {
    setState((prev) => ({ ...prev, agentIdStatus: 'pending', loading: true }));
    setTick((n) => n + 1);
  }, []);

  return { ...state, refresh };
}
