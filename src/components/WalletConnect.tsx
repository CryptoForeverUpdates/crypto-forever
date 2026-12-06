/**
 * WalletConnect — connect/disconnect button & wallet selector modal in the Navbar.
 *
 * Uses EIP-6963 / EIP-1193 injected wallet discovery via wagmi.
 * Handles:
 *  - Syncing with already-authorized MetaMask providers via `reconnect` when EIP-6963
 *    connectors register asynchronously after initial mount (respecting explicit disconnects).
 *  - `connectAsync` with explicit error handling and clear user feedback.
 *  - Safe single-flight switching to BNB Smart Chain (Chain ID 56).
 *  - SIWE authentication kept strictly separate from network switching.
 */

import { AlertTriangle, LogIn, LogOut, ShieldCheck, Sparkles, User, Wallet, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { reconnect } from 'wagmi/actions';
import { useAccount, useConfig, useConnect, useDisconnect } from 'wagmi';
import { useAuth } from '../hooks/useAuth';
import { useSafeSwitchChain } from '../hooks/useSafeSwitchChain';
import { REQUIRED_CHAIN_ID } from '../lib/chainSwitch';
import type { SessionState } from '../hooks/useSession';

interface WalletConnectProps {
  session: SessionState;
  onAuthChange: () => void;
}

function truncateAddress(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

const EXPLICIT_DISCONNECT_KEY = 'cf_wallet_explicit_disconnect';

/** Prevent duplicate concurrent SIWE login prompts if multiple WalletConnect instances mount. */
let activeSiweLoginAddress: string | null = null;

function hasInjectedEthereumProvider(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as Window & { ethereum?: unknown }).ethereum);
}

function formatConnectError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes('user rejected') || lower.includes('user denied') || lower.includes('4001')) {
    return 'Connection request was rejected in your wallet.';
  }
  if (lower.includes('already pending') || lower.includes('-32002')) {
    return 'A wallet connection prompt is already pending in MetaMask. Open MetaMask to approve it.';
  }
  if (lower.includes('provider not found')) {
    return 'No browser wallet extension detected. Install MetaMask or Binance Wallet.';
  }
  if (lower.includes('connector not connected')) {
    return 'Wallet connector is not connected yet. Select your wallet below to connect.';
  }
  return msg;
}

export function WalletConnect({ session, onAuthChange }: WalletConnectProps) {
  const config = useConfig();
  const { address, isConnected, chainId, status: accountStatus, connector: activeConnector } = useAccount();
  const {
    connectAsync,
    connectors,
    isPending: isConnecting,
    error: wagmiConnectError,
    reset: resetConnect,
  } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const {
    switchToBsc,
    isSwitching: isSwitchingChain,
    isCoolingDown: isSwitchCoolingDown,
    error: switchChainError,
  } = useSafeSwitchChain();
  const { status: authStatus, error: authError, rpcWarning, login, logout, clearError: clearAuthError } =
    useAuth(onAuthChange);

  const [modalOpen, setModalOpen] = useState(false);
  const [localConnectError, setLocalConnectError] = useState<string | null>(null);
  const reconnectAttemptedCountRef = useRef(0);

  // Close wallet modal on Escape key
  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  // If EIP-6963 connectors announce after initial mount while disconnected, try passive reconnect once
  // (only if user has not explicitly disconnected). `reconnect` checks `eth_accounts` without popping up MetaMask.
  useEffect(() => {
    if (accountStatus !== 'disconnected' || connectors.length === 0) return;
    if (typeof window !== 'undefined' && window.sessionStorage.getItem(EXPLICIT_DISCONNECT_KEY) === '1') {
      return;
    }
    if (reconnectAttemptedCountRef.current >= connectors.length) return;
    reconnectAttemptedCountRef.current = connectors.length;
    void reconnect(config).catch(() => undefined);
  }, [accountStatus, connectors.length, config]);

  // Clear stale auth error once connector reconnects cleanly
  useEffect(() => {
    if (accountStatus === 'connected' && isConnected && authError?.includes('not connected')) {
      clearAuthError();
    }
  }, [accountStatus, isConnected, authError, clearAuthError]);

  // Guard session validity: destroy stale sessions on account/chain change.
  useEffect(() => {
    // Only act when Wagmi connector is genuinely connected (never while reconnecting/disconnected)
    if (accountStatus !== 'connected' || !isConnected || !address || !activeConnector || session.loading) {
      return;
    }

    // Address mismatch: session belongs to a different wallet account.
    if (session.address && session.address.toLowerCase() !== address.toLowerCase()) {
      void logout();
      return;
    }

    // Wrong chain while authenticated: destroy session and require re-auth on BSC mainnet.
    if (session.address && chainId !== REQUIRED_CHAIN_ID) {
      void logout();
      return;
    }

    // No session yet + correct chain + idle → auto-login (once per address).
    if (!session.address && chainId === REQUIRED_CHAIN_ID && authStatus === 'idle') {
      const normalized = address.toLowerCase();
      if (activeSiweLoginAddress === normalized) return;
      activeSiweLoginAddress = normalized;
      void login(address).finally(() => {
        if (activeSiweLoginAddress === normalized) {
          activeSiweLoginAddress = null;
        }
      });
    }
  }, [
    accountStatus,
    isConnected,
    address,
    activeConnector,
    chainId,
    session.address,
    session.loading,
    authStatus,
    login,
    logout,
  ]);

  const isLoading =
    isConnecting || authStatus === 'loading' || authStatus === 'signing' || authStatus === 'verifying';

  const handleDisconnect = async () => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(EXPLICIT_DISCONNECT_KEY, '1');
    }
    await logout();
    await disconnectAsync().catch(() => undefined);
  };

  const handleOpenModal = () => {
    setLocalConnectError(null);
    resetConnect();
    setModalOpen(true);
  };

  const handleSelectConnector = async (connector: (typeof connectors)[number]) => {
    setLocalConnectError(null);
    resetConnect();
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(EXPLICIT_DISCONNECT_KEY);
    }

    try {
      const res = await connectAsync({ connector });
      if (res.accounts.length > 0) {
        setModalOpen(false);
      } else {
        setLocalConnectError('Wallet connected without an active account. Select an account in MetaMask.');
      }
    } catch (err) {
      const msg = formatConnectError(err);
      // If Wagmi says ConnectorAlreadyConnectedError, sync by closing modal and refreshing
      if (msg.toLowerCase().includes('already connected')) {
        setModalOpen(false);
        return;
      }
      setLocalConnectError(msg);
    }
  };

  // Not connected to a wallet at all
  if (!isConnected) {
    const hasProvider = hasInjectedEthereumProvider();
    // EIP-6963 discovered wallets have id !== 'injected'; keep generic injected fallback if provider exists
    const namedConnectors = connectors.filter((c) => c.id !== 'injected');
    const availableConnectors =
      namedConnectors.length > 0 ? namedConnectors : hasProvider ? connectors : [];

    const connectErrMsg =
      localConnectError ?? (wagmiConnectError ? formatConnectError(wagmiConnectError) : null);

    return (
      <>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isConnecting}
            onClick={handleOpenModal}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Wallet className="h-4 w-4" />
            {isConnecting ? 'Connecting…' : 'Connect Wallet'}
          </button>
        </div>

        {modalOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="wallet-modal-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
              onClick={(e) => {
                if (e.target === e.currentTarget) setModalOpen(false);
              }}
            >
              <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0b152d] p-5 shadow-2xl shadow-slate-950/80 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 id="wallet-modal-title" className="text-sm font-bold text-white">
                        Connect BNB Chain Wallet
                      </h2>
                      <p className="text-[11px] text-slate-300">
                        Sign-In with Ethereum (SIWE) · Chain ID 56
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    aria-label="Close wallet dialog"
                    className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {connectErrMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{connectErrMsg}</span>
                  </div>
                )}

                {availableConnectors.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-200">
                      Select an installed browser wallet:
                    </p>
                    {availableConnectors.map((connector) => (
                      <button
                        key={connector.uid}
                        type="button"
                        disabled={isConnecting}
                        onClick={() => void handleSelectConnector(connector)}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-700/80 bg-[#071024] px-4 py-3 text-left text-xs font-semibold text-white transition hover:border-emerald-500/50 hover:bg-emerald-500/10 disabled:opacity-50"
                      >
                        <span className="flex items-center gap-2.5">
                          {connector.icon ? (
                            <img
                              src={connector.icon}
                              alt=""
                              className="h-5 w-5 rounded"
                            />
                          ) : (
                            <Wallet className="h-4 w-4 text-emerald-400" />
                          )}
                          <span>
                            {connector.name === 'Injected'
                              ? 'Browser Wallet (EIP-1193)'
                              : connector.name}
                          </span>
                        </span>
                        <span className="text-[11px] text-emerald-300">
                          {isConnecting ? 'Connecting…' : 'Connect'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                      <span>No Browser Wallet Extension Detected</span>
                    </div>
                    <p className="text-xs leading-relaxed text-amber-100/90">
                      No EIP-1193 or EIP-6963 wallet provider was found in this browser.
                      To connect a wallet, open this URL in a standard desktop or mobile
                      browser (Chrome, Brave, Edge) with{' '}
                      <strong className="text-white">MetaMask</strong> or{' '}
                      <strong className="text-white">Binance Wallet</strong> installed,
                      and switch to <strong className="text-white">BNB Smart Chain (Chain ID 56)</strong>.
                    </p>
                    <p className="text-[11px] text-slate-300">
                      Note: Embedded preview browsers do not expose wallet extensions.
                      You can still browse the Market section without a wallet.
                    </p>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-xl border border-slate-800 bg-[#071024]/80 p-3 text-[11px] text-slate-300">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    Authentication uses a gasless SIWE message only. Crypto Forever never
                    requests seed phrases, private keys, QR pairing, or token approvals.
                  </span>
                </div>
              </div>
            </div>,
            document.body,
          )}
      </>
    );
  }

  // Wallet connected but SIWE auth in progress
  if (isLoading) {
    const labels: Record<string, string> = {
      loading: 'Preparing…',
      signing: 'Sign in wallet…',
      verifying: 'Verifying…',
    };
    return (
      <div className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-[#0b152d] px-3 py-1.5 text-xs font-semibold text-slate-200">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
        <span>{labels[authStatus] ?? 'Working…'}</span>
        {address && (
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            ({truncateAddress(address)})
          </span>
        )}
      </div>
    );
  }

  // Wrong chain — block authenticated access and offer one-click switch to BSC (56)
  if (isConnected && chainId !== REQUIRED_CHAIN_ID && !isLoading) {
    const switchDisabled = isSwitchingChain || isSwitchCoolingDown;
    return (
      <div className="relative flex items-center gap-2">
        {address && (
          <span className="hidden rounded-xl border border-slate-700 bg-[#0b152d] px-2.5 py-1.5 text-xs font-medium text-slate-200 sm:inline-flex">
            {truncateAddress(address)}
          </span>
        )}
        <button
          type="button"
          disabled={switchDisabled}
          onClick={() => void switchToBsc()}
          title={switchChainError ?? 'Switch network to BNB Smart Chain (Chain ID 56)'}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          {isSwitchingChain
            ? 'Switching…'
            : isSwitchCoolingDown
              ? 'Wait to retry…'
              : 'Switch to BSC (56)'}
        </button>
        <button
          type="button"
          onClick={() => void handleDisconnect()}
          aria-label="Disconnect wallet"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#0b152d] text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
        </button>
        {switchChainError && (
          <div
            role="alert"
            className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-rose-500/40 bg-[#1a0f1a] px-3 py-2 text-[11px] leading-snug text-rose-200 shadow-2xl"
          >
            {switchChainError}
          </div>
        )}
      </div>
    );
  }

  // Auth error — keep address + retry + disconnect clearly visible
  if (authStatus === 'error' && authError) {
    return (
      <div className="relative flex items-center gap-2">
        {address && (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0b152d] px-2.5 py-1.5 text-xs font-semibold text-slate-200">
            <Wallet className="h-3.5 w-3.5 text-amber-300" />
            {truncateAddress(address)}
          </span>
        )}
        <button
          type="button"
          onClick={() => address && chainId === REQUIRED_CHAIN_ID && void login(address)}
          aria-label="Retry sign in"
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500 hover:text-slate-950"
        >
          <LogIn className="h-3.5 w-3.5" />
          <span>Sign In</span>
        </button>
        <button
          type="button"
          onClick={() => void handleDisconnect()}
          aria-label="Disconnect wallet"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#0b152d] text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
        </button>
        <div
          role="alert"
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-rose-500/40 bg-[#1a0f1a] px-3 py-2 text-[11px] leading-snug text-rose-200 shadow-2xl"
        >
          {authError}
        </div>
      </div>
    );
  }

  // Authenticated
  if (session.address) {
    const display = session.agentIdHandle ?? truncateAddress(session.address);
    const hasAgentId = session.agentIdHandle !== null;
    const isUnavailable =
      session.agentIdStatus === 'unavailable' ||
      session.sessionUnavailable ||
      Boolean(rpcWarning);
    const isPending = session.agentIdStatus === 'pending';

    return (
      <div className="flex shrink-0 items-center gap-2">
        {/* Identity badge */}
        <div
          title={rpcWarning ?? (session.agentIdHandle ?? session.address)}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
            hasAgentId
              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
              : 'border-slate-600 bg-[#0b152d] text-slate-100'
          }`}
        >
          {hasAgentId ? (
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
          ) : (
            <User className="h-3.5 w-3.5 shrink-0 text-slate-300" />
          )}
          <span className="max-w-[116px] truncate" title={session.agentIdHandle ?? session.address}>
            {display}
          </span>
          {!hasAgentId && (
            <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
              {isPending ? 'Pending' : isUnavailable ? 'Pending Check' : 'No Agent ID'}
            </span>
          )}
        </div>

        {/* Disconnect */}
        <button
          type="button"
          onClick={() => void handleDisconnect()}
          aria-label="Disconnect wallet"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#0b152d] text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    );
  }

  // Wallet connected, BSC (56) active, awaiting SIWE/session sync
  return (
    <div className="flex shrink-0 items-center gap-2">
      <div className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl border border-slate-700 bg-[#0b152d] px-2.5 py-1.5 text-xs font-semibold text-slate-200">
        <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
        <span>{address ? truncateAddress(address) : 'Connected'}</span>
      </div>
      {address && chainId === REQUIRED_CHAIN_ID && !session.loading && (
        <button
          type="button"
          onClick={() => void login(address)}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500 hover:text-slate-950"
        >
          <LogIn className="h-3.5 w-3.5" />
          <span>Sign In</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => void handleDisconnect()}
        aria-label="Disconnect wallet"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#0b152d] text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}
