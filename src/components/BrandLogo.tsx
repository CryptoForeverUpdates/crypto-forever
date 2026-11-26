/**
 * BrandLogo — Official Crypto Forever logo.
 */
interface BrandLogoProps {
  size?: 'sm' | 'md';
}

export function BrandLogo({ size = 'md' }: BrandLogoProps) {
  const boxClass = size === 'sm' ? 'h-9 w-9' : 'h-10 w-10';

  return (
    <div
      className={`shrink-0 overflow-hidden rounded-full border border-cyan-400/40 bg-[#050b1b] shadow-lg shadow-cyan-500/15 ${boxClass}`}
    >
      <img
        src="/logo.jpg"
        alt="Crypto Forever logo"
        className="h-full w-full object-cover"
      />
    </div>
  );
}
