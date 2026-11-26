import { useState } from 'react';
import {
  Activity,
  BookOpen,
  Lock,
  Menu,
  Newspaper,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { AppSection, DemoRole } from '../types/eventsNews';
import type { SessionState } from '../hooks/useSession';
import { WalletConnect } from './WalletConnect';
import { MemberBadge } from './MemberBadge';
import { SocialLinks } from './SocialLinks';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  demoRole: DemoRole;
  onChangeRole: (role: DemoRole) => void;
  session: SessionState;
  onAuthChange: () => void;
}

const ROLE_OPTIONS: {
  value: DemoRole;
  label: string;
  shortLabel: string;
}[] = [
  { value: 'visitor', label: 'Visitor (Free)', shortLabel: 'Visitor' },
  { value: 'premium', label: 'Premium (Demo)', shortLabel: 'Premium' },
  { value: 'admin', label: 'Admin (Demo)', shortLabel: 'Admin' },
];

export function Navbar({
  activeSection,
  onSelectSection,
  demoRole,
  onChangeRole,
  session,
  onAuthChange,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSectionSelect = (section: AppSection) => {
    onSelectSection(section);
    setMobileMenuOpen(false);
  };

  const activeRoleOption =
    ROLE_OPTIONS.find((option) => option.value === demoRole) ?? ROLE_OPTIONS[0];
  const hasEventsAccess = session.address
    ? Boolean(session.agentIdHandle || session.isAdmin)
    : demoRole !== 'visitor';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060d1f]/95 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8">
        <div className="flex min-h-16 items-center justify-between gap-2 py-2 xl:gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => handleSectionSelect('market')}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
          >
            <BrandLogo size="md" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                  Crypto Forever
                </span>
              </div>
              <p className="hidden text-[11px] font-medium text-slate-400 2xl:block">
                Your Crypto World. One Destination.
              </p>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary Sections"
            className="hidden items-center gap-1.5 rounded-xl border border-slate-800/90 bg-[#0b152d] p-1 md:flex"
          >
            <button
              type="button"
              onClick={() => handleSectionSelect('market')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition xl:gap-2 xl:px-4 xl:text-sm ${
                activeSection === 'market'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Activity className="h-4 w-4" />
              Market
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  activeSection === 'market'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                Live
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSectionSelect('events-news')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition xl:gap-2 xl:px-3.5 xl:text-sm ${
                activeSection === 'events-news'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              {hasEventsAccess ? (
                <Newspaper className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              Events &amp; News
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  activeSection === 'events-news'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-slate-800 text-emerald-300'
                }`}
              >
                {session.address
                  ? 'Live'
                  : demoRole === 'visitor'
                    ? 'Locked'
                    : 'Demo'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSectionSelect('research')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition xl:gap-2 xl:px-4 xl:text-sm ${
                activeSection === 'research'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <BookOpen className="h-4 w-4" />
              Research
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  activeSection === 'research'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {session.agentIdHandle ? 'Full' : 'Public'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSectionSelect('transparency')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition xl:gap-2 xl:px-3 xl:text-sm ${
                activeSection === 'transparency'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Transparency
            </button>

            {session.address && session.isAdmin && (
              <button
                type="button"
                onClick={() => handleSectionSelect('admin')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition xl:gap-2 xl:px-3.5 xl:text-sm ${
                  activeSection === 'admin' || activeSection === 'admin-activity'
                    ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-400/30'
                    : 'text-amber-200 hover:bg-amber-400/15 hover:text-amber-100'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Admin
              </button>
            )}
          </nav>

          {/* Tablet & Desktop right-side: SocialLinks + WalletConnect + MemberBadge + Demo Role Switcher */}
          <div className="hidden shrink-0 items-center gap-2 md:flex lg:gap-2.5">
            <div className="hidden xl:flex">
              <SocialLinks compact />
            </div>
            <WalletConnect session={session} onAuthChange={onAuthChange} />
            {session.address && !session.loading && (
              <MemberBadge session={session} variant="compact" />
            )}

            {/* Desktop Demo Role Switcher — hidden when wallet session is active */}
            {!session.address && (
            <div className="hidden shrink-0 items-center gap-2 lg:flex">
              <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-slate-400 2xl:inline">
                Demo Mode:
              </span>
              <div
                role="group"
                aria-label="Demo access role"
                className="inline-flex items-center rounded-xl border border-slate-800 bg-[#0b152d] p-1"
              >
                {ROLE_OPTIONS.map((option) => {
                  const isActive = demoRole === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => onChangeRole(option.value)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold transition xl:px-2.5 ${
                        isActive
                          ? option.value === 'admin'
                            ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40'
                            : option.value === 'premium'
                              ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                              : 'bg-slate-700/70 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {option.value === 'visitor' && <User className="h-3.5 w-3.5" />}
                      {option.value === 'premium' && <Sparkles className="h-3.5 w-3.5" />}
                      {option.value === 'admin' && <ShieldCheck className="h-3.5 w-3.5" />}
                      {option.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
            )}
          </div>

          {/* Mobile / Tablet Role Indicator + Menu Toggle */}
          <div className="flex items-center gap-2 lg:hidden">
            {!session.address && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                demoRole === 'admin'
                  ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                  : demoRole === 'premium'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-700 bg-[#0b152d] text-slate-300'
              }`}
            >
              {demoRole === 'visitor' && <User className="h-3.5 w-3.5" />}
              {demoRole === 'premium' && <Sparkles className="h-3.5 w-3.5" />}
              {demoRole === 'admin' && <ShieldCheck className="h-3.5 w-3.5" />}
              <span>{activeRoleOption.shortLabel}</span>
            </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-[#0b152d] text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Tablet/Mobile Quick Section & Demo Switcher */}
        {mobileMenuOpen && (
          <div className="space-y-3 border-t border-slate-800/80 py-4 lg:hidden">
            <p className="text-xs font-medium text-slate-400 sm:hidden">
              Your Crypto World. One Destination.
            </p>

            {/* Mobile Wallet Connect (< 768px; 768px+ renders in top bar) */}
            <div className="flex justify-start md:hidden">
              <WalletConnect session={session} onAuthChange={onAuthChange} />
            </div>

            {/* Mobile MemberBadge — shown when wallet connected */}
            {session.address && !session.loading && (
              <div className="px-1">
                <MemberBadge session={session} variant="expanded" />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 md:hidden">
              <button
                type="button"
                onClick={() => handleSectionSelect('market')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  activeSection === 'market'
                    ? 'border-emerald-400/60 bg-emerald-500 text-slate-950'
                    : 'border-slate-800 bg-[#0b152d] text-slate-200'
                }`}
              >
                <Activity className="h-4 w-4" />
                Market
              </button>
              <button
                type="button"
                onClick={() => handleSectionSelect('events-news')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  activeSection === 'events-news'
                    ? 'border-emerald-400/60 bg-emerald-500 text-slate-950'
                    : 'border-slate-800 bg-[#0b152d] text-slate-200'
                }`}
              >
                {demoRole === 'visitor' ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <Newspaper className="h-4 w-4" />
                )}
                Events &amp; News
              </button>
              <button
                type="button"
                onClick={() => handleSectionSelect('research')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  activeSection === 'research'
                    ? 'border-emerald-400/60 bg-emerald-500 text-slate-950'
                    : 'border-slate-800 bg-[#0b152d] text-slate-200'
                }`}
              >
                <BookOpen className="h-4 w-4" />
                Research
              </button>
              <button
                type="button"
                onClick={() => handleSectionSelect('transparency')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  activeSection === 'transparency'
                    ? 'border-emerald-400/60 bg-emerald-500 text-slate-950'
                    : 'border-slate-800 bg-[#0b152d] text-slate-200'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Transparency
              </button>
              {session.address && session.isAdmin && (
                <button
                  type="button"
                  onClick={() => handleSectionSelect('admin')}
                  className={`col-span-2 flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                    activeSection === 'admin' || activeSection === 'admin-activity'
                      ? 'border-amber-400/60 bg-amber-400 text-slate-950'
                      : 'border-amber-500/30 bg-[#0b152d] text-amber-200'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Admin Dashboard
                </button>
              )}
            </div>

            {/* Mobile Social Links */}
            <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#0b152d] px-3 py-2">
              <span className="text-xs font-semibold text-slate-300">Community</span>
              <SocialLinks compact />
            </div>

            {/* Mobile demo role panel — hidden when wallet session is active */}
            {!session.address && (
            <div className="rounded-xl border border-slate-800 bg-[#0b152d] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Demo Access Role
                </span>
                <span className="text-[11px] text-emerald-300">
                  No payments or wallets
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {ROLE_OPTIONS.map((option) => {
                  const isActive = demoRole === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        onChangeRole(option.value);
                        setMobileMenuOpen(false);
                      }}
                      className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
                        isActive
                          ? option.value === 'admin'
                            ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40'
                            : option.value === 'premium'
                              ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                              : 'bg-slate-700 text-white'
                          : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
