import { useState } from 'react';
import { Coins } from 'lucide-react';
import { sanitizeExternalUrl } from '../utils/urlSafety';

interface CoinAvatarProps {
  src: string;
  name: string;
  symbol: string;
  sizeClass?: string;
}

export function CoinAvatar({
  src,
  name,
  symbol,
  sizeClass = 'h-9 w-9',
}: CoinAvatarProps) {
  const safeSrc = sanitizeExternalUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasError = !safeSrc || failedSrc === safeSrc;

  if (hasError) {
    return (
      <div
        role="img"
        aria-label={`${name} (${symbol}) fallback icon`}
        title={`${name} (${symbol})`}
        className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-[#13254b] text-emerald-300`}
      >
        <Coins className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      key={safeSrc}
      src={safeSrc}
      alt={`${name} logo`}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(safeSrc)}
      className={`${sizeClass} shrink-0 rounded-full bg-slate-900/80 object-cover ring-1 ring-slate-700/70`}
    />
  );
}
