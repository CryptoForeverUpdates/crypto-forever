/**
 * MemberBadge — displays the connected wallet's verified Agent ID status.
 *
 * Data source: exclusively from the `session` prop, which is populated by
 * `useSession()` → `GET /api/auth/session` (a server-authenticated endpoint).
 *
 * Variants:
 *   - compact (default, Navbar): single-line pill with an accessible click/hover
 *     popover positioned cleanly below the pill (`right-0 top-full z-50`) so it
 *     never clips inside the header or overflows the viewport.
 *   - expanded (mobile drawer): full inline status card.
 */
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle, ChevronDown, Newspaper, Star, Wallet } from 'lucide-react';
import type { SessionState } from '../hooks/useSession';

interface MemberBadgeProps {
  /** Session from useSession() — never construct or modify client-side. */
  session: SessionState;
  variant?: 'compact' | 'expanded';
}

/** Truncate an Agent ID handle for display (max 18 chars before ellipsis). */
function truncateHandle(handle: string): string {
  return handle.length > 18 ? `${handle.slice(0, 15)}…` : handle;
}

export function MemberBadge({ session, variant = 'compact' }: MemberBadgeProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!popoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [popoverOpen]);

  // Not connected — render nothing
  if (!session.address) return null;

  const hasAgentId = Boolean(session.agentIdHandle);
  const isVerificationUnavailable =
    session.agentIdStatus === 'unavailable' || session.sessionUnavailable;
  const isVerificationPending = session.agentIdStatus === 'pending';

  if (variant === 'expanded') {
    if (session.agentIdHandle) {
      return (
        <div className="flex flex-col gap-1.5">
          <div
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5"
            aria-label="Agent ID Verified"
          >
            <CheckCircle className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Agent ID Verified
              </p>
              <p
                className="truncate text-[11px] font-medium text-emerald-100"
                title={session.agentIdHandle}
              >
                {session.agentIdHandle}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-700/60 bg-slate-800/50 px-2.5 py-1.5">
            <p className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-300">
              Access Unlocked
            </p>
            <div className="flex flex-wrap gap-x-2.5 gap-y-0.5">
              <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                <Newspaper className="h-2.5 w-2.5" aria-hidden="true" />
                Events &amp; News
              </span>
              <span className="flex items-center gap-1 text-[10px] text-emerald-300">
                <Star className="h-2.5 w-2.5" aria-hidden="true" />
                Watchlist
              </span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-1.5">
        <div
          className="flex items-center gap-1.5 rounded-lg border border-slate-600/50 bg-slate-800/70 px-2.5 py-1.5"
          aria-label="Wallet Connected"
        >
          {isVerificationUnavailable || isVerificationPending ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
          ) : (
            <Wallet className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden="true" />
          )}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-200">
              {isVerificationPending
                ? 'Verification Pending'
                : isVerificationUnavailable
                  ? 'Verification Unavailable'
                  : 'Wallet Connected'}
            </p>
            <p className="text-[10px] text-slate-300">
              {isVerificationPending
                ? 'Checking backend verification…'
                : isVerificationUnavailable
                  ? 'Pending backend / RPC check'
                  : 'No Agent ID detected'}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-700/50 bg-slate-900/80 px-2.5 py-1.5">
          <p className="mb-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300">
            {isVerificationUnavailable || isVerificationPending
              ? 'Verification Status: Pending'
              : 'Agent ID Verification'}
          </p>
          <p className="text-[10px] leading-relaxed text-slate-300">
            {isVerificationUnavailable || isVerificationPending ? (
              'Agent ID verification is pending or unavailable until the backend verifies it.'
            ) : (
              <>
                Register a{' '}
                <a
                  href="https://space.id/profile"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
                >
                  BNB Chain Agent ID
                </a>{' '}
                to verify your on-chain handle on your profile.
              </>
            )}
          </p>
        </div>
      </div>
    );
  }

  // Compact Navbar pill + non-clipped popover
  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setPopoverOpen((prev) => !prev)}
        aria-expanded={popoverOpen}
        aria-label={hasAgentId ? 'Agent ID Verified details' : 'Agent ID status details'}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
          hasAgentId
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
            : 'border-amber-400/40 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
        }`}
      >
        {hasAgentId ? (
          <CheckCircle className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
        ) : (
          <Wallet className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
        )}
        <span className="hidden xl:inline">
          {session.agentIdHandle
            ? `Agent ID: ${truncateHandle(session.agentIdHandle)}`
            : isVerificationUnavailable
              ? 'Verification Unavailable'
              : 'Agent ID Status'}
        </span>
        <span className="xl:hidden">
          {session.agentIdHandle ? 'Agent ID' : 'Identity'}
        </span>
        <ChevronDown
          className={`h-3 w-3 transition-transform ${popoverOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {popoverOpen && (
        <div
          role="dialog"
          aria-label={hasAgentId ? 'Agent ID Verified' : 'Agent ID Verification Status'}
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-700/80 bg-[#0b152d] p-3.5 shadow-2xl shadow-slate-950/90"
        >
          {session.agentIdHandle ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    Agent ID Verified
                  </p>
                  <p className="truncate text-xs font-semibold text-white" title={session.agentIdHandle}>
                    {session.agentIdHandle}
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-700/60 bg-[#071024] p-2.5">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  Access Unlocked
                </p>
                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                    <Newspaper className="h-3 w-3" aria-hidden="true" />
                    Events &amp; News
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                    <Star className="h-3 w-3" aria-hidden="true" />
                    Watchlist
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
                    Wallet Connected
                  </p>
                  <p className="text-[11px] text-slate-300">No Agent ID detected</p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-700/60 bg-[#071024] p-2.5">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  {isVerificationUnavailable || isVerificationPending
                    ? 'Verification Pending / Unavailable'
                    : 'Agent ID Verification'}
                </p>
                <p className="text-xs leading-relaxed text-slate-300">
                  {isVerificationUnavailable || isVerificationPending ? (
                    'Agent ID verification is pending or currently unavailable until the backend verifies it.'
                  ) : (
                    <>
                      Register a{' '}
                      <a
                        href="https://space.id/profile"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
                      >
                        BNB Chain Agent ID
                      </a>{' '}
                      to verify your on-chain handle via SIWE.
                    </>
                  )}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
