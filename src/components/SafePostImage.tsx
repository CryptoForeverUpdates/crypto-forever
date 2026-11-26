import { useState } from 'react';
import { Newspaper } from 'lucide-react';
import { sanitizeImageUrl } from '../utils/urlSafety';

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
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showFallback = !safeSrc || failedSrc === safeSrc;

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
        key={safeSrc}
        src={safeSrc}
        alt={alt}
        loading="lazy"
        onError={() => {
          setFailedSrc(safeSrc);
          onImageError?.();
        }}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
