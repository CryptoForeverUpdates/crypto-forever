/**
 * PremiumPage — `/premium` route view.
 *
 * Explains Crypto Forever Premium (strictly Agent ID-gated, no paid purchases,
 * no wallet transfers, no bonuses or payouts), shows Research Briefings previews,
 * integrates the existing wallet/SIWE flow, and displays eligibility or unlocked access.
 */
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Lock,
  Newspaper,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import type { SessionState } from '../hooks/useSession';
import { WalletConnect } from './WalletConnect';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

interface PublicResearchPreview {
  slug: string;
  title: string;
  projectName: string;
  teaser: string;
  uncertaintyLabel: string;
  lastUpdated: string;
}

interface PremiumPageProps {
  session: SessionState;
  onAuthChange: () => void;
  onBackToMarket: () => void;
  onOpenResearch: () => void;
  onOpenEventsNews: () => void;
}

export function PremiumPage({
  session,
  onAuthChange,
  onBackToMarket,
  onOpenResearch,
  onOpenEventsNews,
}: PremiumPageProps) {
  const [previews, setPreviews] = useState<PublicResearchPreview[]>([]);
  const [loadingPreviews, setLoadingPreviews] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/research`);
        if (!res.ok) return;
        const json = (await res.json()) as { entries?: PublicResearchPreview[] };
        if (!cancelled && Array.isArray(json.entries)) {
          setPreviews(json.entries.slice(0, 3));
        }
      } catch {
        // Non-fatal: page still renders cleanly without preview list
      } finally {
        if (!cancelled) setLoadingPreviews(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const isVerifiedMember = Boolean(session.address && session.agentIdHandle);

  return (
    <section aria-labelledby="premium-page-heading" className="space-y-6">
      <div>
        <button
          type="button"
          onClick={onBackToMarket}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0b152d] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Market
        </button>
      </div>

      {/* Hero Card */}
      <div className="relative overflow-hidden rounded-3xl border border-cyan-400/40 bg-gradient-to-br from-[#071130] via-[#0d1b46] to-[#1a0f42] p-6 shadow-2xl shadow-slate-950/70 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-purple-500/20 blur-3xl"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-cyan-400/60 bg-[#050b1b] shadow-lg shadow-cyan-500/20 sm:h-20 sm:w-20">
              <img src="/logo.jpg" alt="Crypto Forever logo" className="h-full w-full object-cover" />
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-cyan-200">
                <Sparkles className="h-3.5 w-3.5" />
                Crypto Forever Premium · Agent ID-Gated
              </div>
              <h1
                id="premium-page-heading"
                className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
              >
                Verified Agent ID Membership
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-200">
                Premium access in Crypto Forever is granted exclusively through server-side
                BNB Chain Agent ID verification — never through paid subscriptions, token
                transfers, or financial bonuses.
              </p>
            </div>
          </div>

          <div className="shrink-0">
            <WalletConnect session={session} onAuthChange={onAuthChange} />
          </div>
        </div>
      </div>

      {/* Verification Status Banner */}
      {isVerifiedMember ? (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <div>
                <p className="text-sm font-bold text-white">
                  Agent ID Verified: <span className="text-emerald-300">{session.agentIdHandle}</span>
                </p>
                <p className="text-xs text-slate-300">
                  Your wallet passed server-side HandleRegistry verification. All Premium sections are unlocked.
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onOpenResearch}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <BookOpen className="h-4 w-4" />
              Open Full Research Briefings
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenEventsNews}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-[#0b152d] px-4 py-2.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/15"
            >
              <Newspaper className="h-4 w-4" />
              Open Events &amp; News
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
            <Lock className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              {session.address
                ? 'Connected Wallet Has No Verified Agent ID'
                : 'Connect Your BNB Smart Chain Wallet to Verify Agent ID'}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-200">
            {session.address
              ? 'Your connected wallet does not currently hold a BNB Chain Agent ID (.ai handle) on the HandleRegistry contract. Mint or claim an Agent ID on BNB Smart Chain, then sign in again to unlock Premium content.'
              : 'Use the Connect Wallet button above to connect MetaMask or Binance Wallet on BNB Smart Chain (Chain ID 56) and sign a gasless SIWE message. No transactions or payments are required.'}
          </p>
          <a
            href="https://space.id/profile"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
          >
            Check Agent ID Eligibility on SPACE ID
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {/* Feature Overview + Agent ID Explanation */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-5 space-y-3">
          <h2 className="text-base font-bold text-white">Premium Features Included</h2>
          <ul className="space-y-2.5 text-xs text-slate-300">
            <li className="flex items-start gap-2.5">
              <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
              <span>
                <strong className="text-white">Full Research Briefings:</strong> Deep-dive project
                overviews, utility notes, token metadata, ecosystem context, risks, and source links.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Newspaper className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>
                <strong className="text-white">Curated Events &amp; News:</strong> Full member-only
                event schedules and ecosystem news briefings.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Star className="mt-0.5 h-4 w-4 shrink-0 text-purple-300" />
              <span>
                <strong className="text-white">Personal Watchlist:</strong> Wallet-scoped coin
                watchlist persisted securely on the backend.
              </span>
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2 text-white">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">How Agent ID Verification Works</h2>
          </div>
          <ol className="list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-300">
            <li>Connect an injected browser wallet on BNB Smart Chain (Chain ID 56).</li>
            <li>Sign a gasless Sign-In with Ethereum (SIWE) message — no on-chain transaction.</li>
            <li>
              The backend queries <code className="rounded bg-slate-900 px-1 text-emerald-300">balanceOf</code> and{' '}
              <code className="rounded bg-slate-900 px-1 text-emerald-300">handleOf</code> on the BNB Chain
              HandleRegistry contract and enforces access via an HttpOnly session cookie.
            </li>
          </ol>
        </div>
      </div>

      {/* Research Briefings Preview */}
      <div className="rounded-2xl border border-slate-800 bg-[#0b152d] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">Research Briefings Preview</h2>
            <p className="text-xs text-slate-400">
              Public teasers below — full briefings unlock after server-side Agent ID verification.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenResearch}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
          >
            View All Research
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {loadingPreviews ? (
          <p className="text-xs text-slate-400">Loading Research Briefings preview…</p>
        ) : previews.length === 0 ? (
          <p className="text-xs text-slate-400">
            Visit the Research section to browse published briefings.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {previews.map((entry) => (
              <div
                key={entry.slug}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#071024] p-4 space-y-2"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                      {entry.projectName}
                    </span>
                    <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                      {entry.uncertaintyLabel}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white">{entry.title}</h3>
                  <p className="line-clamp-3 text-xs leading-relaxed text-slate-300">
                    {entry.teaser}
                  </p>
                </div>
                <p className="text-[11px] text-slate-400">Updated {entry.lastUpdated}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
