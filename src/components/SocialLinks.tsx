/**
 * SocialLinks — clickable Telegram and X (Twitter) links for Crypto Forever.
 * External links always open in a new tab with `rel="noopener noreferrer"`.
 */

const SOCIAL_LINKS = {
  telegram: 'https://t.me/CryptoForeverUpdates',
  x: 'https://x.com/CryptoForeverUp',
} as const;

interface SocialLinksProps {
  compact?: boolean;
}

export function SocialLinks({ compact = false }: SocialLinksProps) {
  const linkClass = compact
    ? 'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#0b152d] text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300'
    : 'inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0b152d] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:text-emerald-300';

  return (
    <div className="flex items-center gap-2">
      <a
        href={SOCIAL_LINKS.telegram}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Crypto Forever on Telegram"
        title="Telegram — @CryptoForeverUpdates"
        className={linkClass}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
          <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
        </svg>
        {!compact && <span>Telegram</span>}
      </a>

      <a
        href={SOCIAL_LINKS.x}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Crypto Forever on X (Twitter)"
        title="X (Twitter) — @CryptoForeverUp"
        className={linkClass}
      >
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
        {!compact && <span>X</span>}
      </a>
    </div>
  );
}
