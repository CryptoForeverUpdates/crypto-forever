/**
 * PremiumBanner — Prominent clickable promotional banner at the top of the Market Page.
 *
 * Visual design inspired by the Crypto Forever neon blue/purple + Bitcoin aesthetic,
 * strictly scoped to Verified Agent ID Access (no paid purchases, bonuses, or payouts).
 * Clicking anywhere on the banner navigates internally to `/premium`.
 */
import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';

interface PremiumBannerProps {
  onExplorePremium: () => void;
}

export function PremiumBanner({ onExplorePremium }: PremiumBannerProps) {
  return (
    <a
      href="/premium"
      onClick={(e) => {
        e.preventDefault();
        onExplorePremium();
      }}
      aria-label="Crypto Forever Premium — Unlock Exclusive Research with Verified Agent ID Access. Explore Premium."
      className="group relative block w-full overflow-hidden rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-r from-[#050d28] via-[#0c1b4d] to-[#1a0f44] p-5 shadow-[0_0_35px_rgba(34,211,238,0.16)] transition duration-200 hover:border-purple-400/80 hover:shadow-[0_0_45px_rgba(168,85,247,0.28)] focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-400/60 sm:p-6"
    >
      {/* Neon ambient glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-cyan-500/20 blur-3xl transition group-hover:bg-cyan-400/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 right-8 h-56 w-56 rounded-full bg-fuchsia-500/20 blur-3xl transition group-hover:bg-purple-500/30"
      />

      {/* Subtle candlestick/grid visual accent */}
      <svg
        aria-hidden="true"
        viewBox="0 0 240 80"
        className="pointer-events-none absolute right-6 top-2 hidden h-20 w-56 opacity-20 md:block"
        fill="none"
      >
        <rect x="20" y="34" width="6" height="28" rx="2" fill="#34d399" />
        <rect x="44" y="24" width="6" height="34" rx="2" fill="#22d3ee" />
        <rect x="68" y="30" width="6" height="22" rx="2" fill="#34d399" />
        <rect x="92" y="18" width="6" height="38" rx="2" fill="#22d3ee" />
        <rect x="116" y="12" width="6" height="44" rx="2" fill="#34d399" />
        <path
          d="M12 60 L54 42 L94 34 L140 16 L190 8"
          stroke="#34d399"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>

      <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        {/* Left: Official Logo + Bitcoin Coin Accent + Headline */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative flex shrink-0 items-center">
            <div className="h-16 w-16 overflow-hidden rounded-full border-2 border-cyan-400/70 bg-[#050b1b] shadow-[0_0_24px_rgba(34,211,238,0.35)] sm:h-20 sm:w-20">
              <img
                src="/logo.jpg"
                alt="Crypto Forever"
                className="h-full w-full object-cover"
              />
            </div>
            {/* Golden Bitcoin coin badge */}
            <div
              aria-hidden="true"
              className="-ml-4 mt-8 flex h-9 w-9 items-center justify-center rounded-full border-2 border-amber-300/80 bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/30"
            >
              ₿
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-widest text-cyan-200">
              <Sparkles className="h-3 w-3 text-cyan-300" />
              CRYPTO FOREVER PREMIUM
            </div>
            <h2 className="bg-gradient-to-r from-white via-cyan-100 to-purple-200 bg-clip-text text-xl font-black tracking-tight text-transparent sm:text-2xl lg:text-3xl">
              Unlock Exclusive Research
            </h2>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 sm:text-sm">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              Verified Agent ID Access
            </p>
          </div>
        </div>

        {/* Right: CTA */}
        <div className="flex shrink-0 items-center">
          <span className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-emerald-400 to-purple-400 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-cyan-500/25 transition group-hover:scale-[1.02] group-hover:brightness-110">
            Explore Premium
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </a>
  );
}
