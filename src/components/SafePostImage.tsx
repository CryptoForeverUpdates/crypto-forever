import { useState } from 'react';
import { Newspaper } from 'lucide-react';
import { isTelegramMediaPath, sanitizeImageUrl } from '../utils/urlSafety';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

interface SafePostImageProps {
  src: string;
  alt: string;
  containerClassName: string;
  fallbackClassName: string;
  onImageError?: () => void;
}

export function SafePostImage({
  src,
  alt,
  containerClassName,
  fallbackClassName,
  onImageError,
}: SafePostImageProps) {
  const safeSrc = sanitizeImageUrl(src);
  const resolvedSrc = safeSrc && isTelegramMediaPath(safeSrc) ? `${API_BASE}${safeSrc}` : safeSrc;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showFallback = !resolvedSrc || failedSrc === resolvedSrc;

  if (showFallback) {
    return (
      <div className={fallbackClassName}>
        <Newspaper className="h-7 w-7 text-emerald-400/50" />
      </div>
    );
  }

  return (
    <div className={containerClassName}>
      <img
        key={resolvedSrc}
        src={resolvedSrc}
        alt={alt}
        loading="lazy"
        onError={() => {
          setFailedSrc(resolvedSrc);
          onImageError?.();
        }}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
