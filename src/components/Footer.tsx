import { BrandLogo } from './BrandLogo';
import { SocialLinks } from './SocialLinks';

interface FooterProps {
  onOpenTransparency?: () => void;
}

const BUSINESS_EMAIL = 'cryptoforeverupdates@gmail.com';

export function Footer({ onOpenTransparency }: FooterProps) {
  return (
    <footer className="mt-14 border-t border-slate-800/80 bg-[#050b1b] py-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 text-xs text-slate-300 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <BrandLogo size="sm" />
              <div>
                <p className="text-sm font-bold text-white">Crypto Forever</p>
                <p className="text-[11px] text-slate-400">Your Crypto World. One Destination.</p>
              </div>
            </div>
            {onOpenTransparency && (
              <button
                type="button"
                onClick={onOpenTransparency}
                className="text-xs font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
              >
                Project Transparency
              </button>
            )}
          </div>
          <p className="text-slate-300">
            For business collaboration:{' '}
            <a
              href={`mailto:${BUSINESS_EMAIL}`}
              className="font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
            >
              {BUSINESS_EMAIL}
            </a>
          </p>
        </div>

        <div className="flex flex-col items-start gap-3 lg:items-end">
          <SocialLinks />
          <div className="space-y-1 lg:text-right">
            <p className="text-slate-300">
              Live cryptocurrency market prices with automatic refresh.
            </p>
            <p className="text-slate-400">
              Gasless SIWE authentication &amp; read-only BNB Chain Agent ID verification — no payments or token transfers.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
