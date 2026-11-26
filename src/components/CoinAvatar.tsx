import { useState } from 'react';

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
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasError = !src || failedSrc === src;

  if (hasError) {
    return (
      <div
        aria-hidden="true"
        className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-[#13254b] text-xs font-bold text-emerald-300`}
      >
        {symbol.slice(0, 3) || '?'}
      </div>
    );
  }

  return (
    <img
      key={src}
      src={src}
      alt={`${name} logo`}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className={`${sizeClass} shrink-0 rounded-full bg-slate-900/80 object-cover ring-1 ring-slate-700/70`}
    />
  );
}
