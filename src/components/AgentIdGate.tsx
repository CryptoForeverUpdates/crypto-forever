/**
 * AgentIdGate — wraps premium content with a clear access gate.
 *
 * Shows children only when the user is authenticated AND has a verified
 * Agent ID handle. Otherwise renders a CTA with:
 *   - A step-by-step guide for new users
 *   - A "What is an Agent ID?" expandable accordion
 *   - Links only to official BNB Chain / SPACE ID documentation
 *
 * This component works alongside the existing PremiumDemoGate:
 *  - In live (wallet) mode, visitors see AgentIdGate.
 *  - In demo mode, visitors see PremiumDemoGate (unchanged).
 *
 * Data source: session prop from useSession() — never localStorage.
 * This component performs no network calls of its own.
 */

import { useState } from 'react';
import { ChevronDown, ChevronUp, Lock, Sparkles, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SessionState } from '../hooks/useSession';

interface AgentIdGateProps {
  session: SessionState;
  children: ReactNode;
}

function AgentIdAccordion() {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-xl border border-slate-700/60 bg-[#060e20]/90">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
      >
        <span className="text-xs font-semibold text-emerald-300">
          What is a BNB Chain Agent ID?
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="border-t border-slate-800 px-4 pb-4 pt-3 text-xs leading-relaxed text-slate-400 space-y-2">
          <p>
            A <strong className="text-slate-200">BNB Chain Agent ID</strong> is a
            human-readable Web3 identity issued by{' '}
            <a
              href="https://space.id"
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 underline-offset-2 hover:underline"
            >
              SPACE ID
            </a>{' '}
            (e.g. <code className="rounded bg-slate-800 px-1 py-0.5">alice.bnb</code>).
            It is a non-fungible token (NFT) on BNB Smart Chain that proves
            ownership of a unique identity handle.
          </p>
          <p>
            Crypto Forever uses Agent ID to verify membership without passwords or
            email addresses. Your wallet signs a one-time message — no transaction
            is submitted and no gas is spent on sign-in.
          </p>
          <p className="font-medium text-slate-300">
            Official resources (open in new tab):
          </p>
          <ul className="space-y-1 list-disc list-inside">
            <li>
              <a
                href="https://space.id/profile"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 underline-offset-2 hover:underline"
              >
                Get an Agent ID on SPACE ID
              </a>
            </li>
            <li>
              <a
                href="https://docs.space.id"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 underline-offset-2 hover:underline"
              >
                SPACE ID documentation
              </a>
            </li>
            <li>
              <a
                href="https://www.bnbchain.org/en/agent-id"
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 underline-offset-2 hover:underline"
              >
                BNB Chain Agent ID overview
              </a>
            </li>
          </ul>
          <p className="text-slate-500">
            Crypto Forever does not sell Agent IDs and is not affiliated with
            SPACE ID. Purchasing an Agent ID is entirely at your own discretion
            and risk.
          </p>
        </div>
      )}
    </div>
  );
}

export function AgentIdGate({ session, children }: AgentIdGateProps) {
  // Loading — show minimal placeholder to avoid layout shift
  if (session.loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
      </div>
    );
  }

  // Not authenticated or no Agent ID
  if (!session.address || !session.agentIdHandle) {
    const isConnected = !!session.address;

    return (
      <section
        aria-labelledby="agent-id-gate-heading"
        className="mx-auto max-w-3xl py-6 sm:py-10"
      >
        <div className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-[#0d1b3a] via-[#0a152e] to-[#071024] p-7 shadow-2xl shadow-slate-950/60 sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl"
          />

          <div className="relative space-y-6">
            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Lock className="h-3.5 w-3.5" />
                Agent ID Members Only
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1 text-xs font-semibold text-slate-300">
                Powered by BNB Agent ID
              </span>
            </div>

            {/* Heading */}
            <div className="space-y-3">
              <h1
                id="agent-id-gate-heading"
                className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
              >
                {isConnected
                  ? 'Agent ID Not Found for This Wallet'
                  : 'This Content is for Agent ID Members'}
              </h1>
              <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                {isConnected
                  ? 'Your connected wallet does not hold a BNB Chain Agent ID. You can still save coins to your personal Watchlist. To unlock Premium Posts and full Research Briefings, obtain an Agent ID on BNB Chain and sign in again.'
                  : 'Connect a BNB wallet that holds an Agent ID to unlock exclusive crypto events, institutional news briefings, and full research content.'}
              </p>
            </div>

            {/* Feature cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-[#071024]/90 p-3.5">
                <Lock className="h-4 w-4 text-emerald-400" />
                <p className="mt-2 text-xs font-semibold text-white">Zero Content Leakage</p>
                <p className="mt-1 text-xs text-slate-400">
                  No headlines or previews are shown to non-members.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#071024]/90 p-3.5">
                <Sparkles className="h-4 w-4 text-emerald-400" />
                <p className="mt-2 text-xs font-semibold text-white">Curated Briefings</p>
                <p className="mt-1 text-xs text-slate-400">
                  Exclusive events and news curated for verified Agent ID holders.
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#071024]/90 p-3.5">
                <Wallet className="h-4 w-4 text-emerald-400" />
                <p className="mt-2 text-xs font-semibold text-white">Wallet-Gated Access</p>
                <p className="mt-1 text-xs text-slate-400">
                  Verified on-chain via the official BNB Agent ID registry contract.
                </p>
              </div>
            </div>

            {/* Step-by-step guide — only for unauthenticated users */}
            {!isConnected && (
              <div className="rounded-2xl border border-slate-800 bg-[#060e20]/90 p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  How to unlock in 3 steps
                </p>
                <ol className="mt-3 space-y-2.5">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                      1
                    </span>
                    <span className="text-xs text-slate-400">
                      <strong className="text-slate-200">Get a BNB Chain Agent ID</strong> — visit{' '}
                      <a
                        href="https://space.id/profile"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 underline-offset-2 hover:underline"
                      >
                        space.id/profile
                      </a>{' '}
                      and register a handle on BNB Smart Chain.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                      2
                    </span>
                    <span className="text-xs text-slate-400">
                      <strong className="text-slate-200">Connect your wallet</strong> — click{' '}
                      <em>Connect Wallet</em> in the top bar and switch to{' '}
                      <strong className="text-slate-200">BNB Smart Chain (Chain ID 56)</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                      3
                    </span>
                    <span className="text-xs text-slate-400">
                      <strong className="text-slate-200">Sign the authentication message</strong> —
                      a one-time, gasless signature. No transaction is submitted. Access is granted
                      instantly if your wallet holds an Agent ID.
                    </span>
                  </li>
                </ol>
              </div>
            )}

            {/* Connected but no Agent ID — shorter prompt */}
            {isConnected && (
              <div className="rounded-2xl border border-slate-800 bg-[#060e20]/90 p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  How to get an Agent ID
                </p>
                <ol className="mt-3 space-y-2.5">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                      1
                    </span>
                    <span className="text-xs text-slate-400">
                      Visit{' '}
                      <a
                        href="https://space.id/profile"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 underline-offset-2 hover:underline"
                      >
                        space.id/profile
                      </a>{' '}
                      and register a handle on BNB Smart Chain.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                      2
                    </span>
                    <span className="text-xs text-slate-400">
                      Sign out from Crypto Forever and sign in again with the same wallet.
                      Agent ID status is verified once at sign-in time.
                    </span>
                  </li>
                </ol>
              </div>
            )}

            {/* What is an Agent ID? accordion */}
            <AgentIdAccordion />

            {/* Disclaimer */}
            <p className="text-[11px] leading-relaxed text-slate-500">
              Crypto Forever does not issue Agent IDs, process payments, or store private keys.
              Obtaining an Agent ID is a separate action on the BNB Chain and is entirely at
              your own discretion. This platform is informational only and is not financial advice.
            </p>
          </div>
        </div>
      </section>
    );
  }

  // Authenticated with Agent ID — render children
  return <>{children}</>;
}
