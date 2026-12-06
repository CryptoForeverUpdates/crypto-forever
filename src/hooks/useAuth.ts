/**
 * useAuth — SIWE login / logout flow.
 *
 * Login steps:
 *  1. GET /api/auth/nonce   → random nonce (5-min TTL)
 *  2. Build EIP-4361 message (domain, uri, chainId 56, nonce)
 *  3. wallet_signMessage via wagmi signMessage
 *  4. POST /api/auth/verify → server validates sig + nonce, sets HttpOnly session cookie
 *  5. Call refresh() on the useSession hook to sync state
 *
 * Logout:
 *  POST /api/auth/logout → server clears session cookie
 *
 * Constraints:
 *  - Chain ID in SIWE message is always 56 (BNB mainnet) per server requirement.
 *  - Domain and URI come from window.location to match SIWE_DOMAIN / SIWE_URI env vars.
 *  - No private keys, seed phrases, or pairing codes are ever collected.
 */

import { useCallback, useState } from 'react';
import { useSignMessage } from 'wagmi';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

/** BNB Smart Chain mainnet — always used in SIWE message regardless of connected chain. */
const SIWE_CHAIN_ID = 56;

export type AuthStatus = 'idle' | 'loading' | 'signing' | 'verifying' | 'error';

export interface UseAuthReturn {
  status: AuthStatus;
  error: string | null;
  rpcWarning: string | null;
  login: (address: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

function buildSiweMessage(params: {
  address: string;
  nonce: string;
  domain: string;
  uri: string;
  chainId: number;
}): string {
  const { address, nonce, domain, uri, chainId } = params;
  const issuedAt = new Date().toISOString();
  return [
    `${domain} wants you to sign in with your Ethereum account:`,
    address,
    '',
    'Sign in to Crypto Forever — your crypto world, one destination.',
    '',
    `URI: ${uri}`,
    `Version: 1`,
    `Chain ID: ${chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ].join('\n');
}

export function useAuth(onAuthChange: () => void): UseAuthReturn {
  const [status, setStatus] = useState<AuthStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [rpcWarning, setRpcWarning] = useState<string | null>(null);
  const { signMessageAsync } = useSignMessage();

  const login = useCallback(async (address: string) => {
    setStatus('loading');
    setError(null);
    setRpcWarning(null);

    try {
      // 1. Fetch nonce (address query param required by backend)
      const nonceRes = await fetch(
        `${API_BASE}/api/auth/nonce?address=${encodeURIComponent(address)}`,
        { credentials: 'include' },
      );
      if (!nonceRes.ok) {
        const body = (await nonceRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? 'Failed to fetch nonce from server.');
      }
      const nonceData = (await nonceRes.json()) as {
        nonce: string;
        domain?: string;
        uri?: string;
        chainId?: number;
      };

      // 2. Build SIWE message matching server-expected domain/URI/chainId
      const domain = nonceData.domain ?? window.location.hostname;
      const uri = nonceData.uri ?? window.location.origin;
      const chainId = nonceData.chainId ?? SIWE_CHAIN_ID;
      const message = buildSiweMessage({
        address,
        nonce: nonceData.nonce,
        domain,
        uri,
        chainId,
      });

      // 3. Sign
      setStatus('signing');
      const signature = await signMessageAsync({ message });

      // 4. Verify on server
      setStatus('verifying');
      const verifyRes = await fetch(`${API_BASE}/api/auth/verify`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, signature }),
      });
      if (!verifyRes.ok) {
        const body = (await verifyRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? 'Signature verification failed.');
      }

      const verifyData = (await verifyRes.json().catch(() => ({}))) as {
        agentIdRpcWarning?: string | null;
      };
      setRpcWarning(verifyData.agentIdRpcWarning ?? null);

      setStatus('idle');
      onAuthChange();
    } catch (err: unknown) {
      // User rejected the wallet prompt — treat as a soft cancel, not a hard error
      const msg = err instanceof Error ? err.message : String(err);
      const isUserReject =
        msg.includes('User rejected') ||
        msg.includes('user rejected') ||
        msg.includes('User denied');
      const isConnectorNotConnected =
        msg.includes('Connector not connected') ||
        msg.includes('ConnectorNotConnectedError');
      setStatus('error');
      setError(
        isUserReject
          ? 'Wallet sign request was cancelled.'
          : isConnectorNotConnected
            ? 'Wallet connector is not connected in this tab. Click Connect Wallet to reconnect MetaMask.'
            : msg,
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signMessageAsync, onAuthChange]);

  const clearError = useCallback(() => {
    setError(null);
    setStatus((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  const logout = useCallback(async () => {
    setStatus('loading');
    try {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Ignore network errors — clear local state regardless
    }
    setStatus('idle');
    setError(null);
    setRpcWarning(null);
    onAuthChange();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onAuthChange]);

  return { status, error, rpcWarning, login, logout, clearError };
}
