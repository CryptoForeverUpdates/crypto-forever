import { EyeOff, Lock, ShieldCheck, Sparkles } from 'lucide-react';

interface PremiumDemoGateProps {
  onActivatePremium: () => void;
  onActivateAdmin: () => void;
}

/**
 * Strictly isolated gate rendered for non-premium visitors.
 * Receives zero post records so no headlines, previews, or images are ever rendered or leaked.
 */
export function PremiumDemoGate({
  onActivatePremium,
  onActivateAdmin,
}: PremiumDemoGateProps) {
  return (
    <section
      aria-labelledby="events-news-gate-heading"
      className="mx-auto max-w-3xl py-6 sm:py-10"
    >
      <div className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-[#0d1b3a] via-[#0a152e] to-[#071024] p-7 shadow-2xl shadow-slate-950/60 sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl"
        />

        <div className="relative space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              Members-Only Section
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1 text-xs font-semibold text-slate-300">
              Demo Access Mode · No Payments or Wallets
            </span>
          </div>

          <div className="space-y-3">
            <h1
              id="events-news-gate-heading"
              className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
            >
              Events &amp; News is Locked for Non-Premium Visitors
            </h1>
            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              All published briefings, event schedules, headlines, post previews, and post imagery are completely hidden unless you have Premium Member access.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-[#071024]/90 p-3.5">
              <EyeOff className="h-4.5 w-4.5 text-emerald-400" />
              <p className="mt-2 text-xs font-semibold text-white">
                Zero Content Leakage
              </p>
              <p className="mt-1 text-xs text-slate-400">
                No headlines, previews, or images are shown to public visitors.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#071024]/90 p-3.5">
              <Sparkles className="h-4.5 w-4.5 text-emerald-400" />
              <p className="mt-2 text-xs font-semibold text-white">
                Curated Briefings
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Premium demo members read all admin-published events and news.
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#071024]/90 p-3.5">
              <ShieldCheck className="h-4.5 w-4.5 text-emerald-400" />
              <p className="mt-2 text-xs font-semibold text-white">
                Admin-Only Publishing
              </p>
              <p className="mt-1 text-xs text-slate-400">
                No public submissions or comments—only verified admin posts.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#060e20]/90 p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Preview with Demo Mode
            </p>
            <p className="mt-1 text-xs text-slate-400">
              This is an instant frontend demo toggle. No credit card, checkout, wallet connection, or crypto transaction is required.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={onActivatePremium}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
              >
                <Sparkles className="h-4 w-4" />
                Enter Premium Demo Mode
              </button>
              <button
                type="button"
                onClick={onActivateAdmin}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
              >
                <ShieldCheck className="h-4 w-4" />
                Open Admin Demo Studio
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
