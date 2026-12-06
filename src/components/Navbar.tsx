import { useState } from 'react';
import {
  Activity,
  Info,
  Menu,
  Newspaper,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AppSection } from '../types/eventsNews';
import type { SessionState } from '../hooks/useSession';
import { WalletConnect } from './WalletConnect';
import { MemberBadge } from './MemberBadge';
import { SocialLinks } from './SocialLinks';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  session: SessionState;
  onAuthChange: () => void;
}

export function Navbar({
  activeSection,
  onSelectSection,
  session,
  onAuthChange,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSectionSelect = (section: AppSection) => {
    onSelectSection(section);
    setMobileMenuOpen(false);
  };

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
              <Newspaper className="h-4 w-4" />
              Events &amp; News
            </button>

            <button
              type="button"
              onClick={() => handleSectionSelect('about')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition xl:gap-2 xl:px-3 xl:text-sm ${
                activeSection === 'about'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Info className="h-4 w-4" />
              About
            </button>

            {session.address && session.isAdmin && (
              <button
                type="button"
                onClick={() => handleSectionSelect('admin')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition xl:gap-2 xl:px-3.5 xl:text-sm ${
                  activeSection === 'admin'
                    ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-400/30'
                    : 'text-amber-200 hover:bg-amber-400/15 hover:text-amber-100'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                Admin
              </button>
            )}
          </nav>

          {/* Desktop right-side: SocialLinks + WalletConnect + MemberBadge */}
          <div className="hidden shrink-0 items-center gap-2 md:flex lg:gap-2.5">
            <div className="hidden xl:flex">
              <SocialLinks compact />
            </div>
            <WalletConnect session={session} onAuthChange={onAuthChange} />
            {session.address && !session.loading && (
              <MemberBadge session={session} variant="compact" />
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <div className="flex items-center gap-2 md:hidden">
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

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="space-y-3 border-t border-slate-800/80 py-4 md:hidden">
            <p className="text-xs font-medium text-slate-400 sm:hidden">
              Your Crypto World. One Destination.
            </p>

            {/* Mobile Wallet Connect (< 768px; 768px+ renders in top bar) */}
            <div className="flex justify-start">
              <WalletConnect session={session} onAuthChange={onAuthChange} />
            </div>

            {/* Mobile MemberBadge — shown when wallet connected */}
            {session.address && !session.loading && (
              <div className="px-1">
                <MemberBadge session={session} variant="expanded" />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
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
                <Newspaper className="h-4 w-4" />
                Events &amp; News
              </button>
              <button
                type="button"
                onClick={() => handleSectionSelect('about')}
                className={`col-span-2 flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                  activeSection === 'about'
                    ? 'border-emerald-400/60 bg-emerald-500 text-slate-950'
                    : 'border-slate-800 bg-[#0b152d] text-slate-200'
                }`}
              >
                <Info className="h-4 w-4" />
                About
              </button>
              {session.address && session.isAdmin && (
                <button
                  type="button"
                  onClick={() => handleSectionSelect('admin')}
                  className={`col-span-2 flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                    activeSection === 'admin'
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
          </div>
        )}
      </div>
    </header>
  );
}
