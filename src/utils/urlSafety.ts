const SAFE_RASTER_DATA_PREFIXES = [
  'data:image/png;base64,',
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/webp;base64,',
  'data:image/gif;base64,',
];

const UNSAFE_SVG_PATTERN = /<script\b|javascript:|on[a-z]+\s*=|<foreignObject\b/i;

/**
 * Validates that an external link uses an explicit http:// or https:// protocol.
 */
export function sanitizeExternalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }

  return '';
}

/**
 * Validates that an image URL is http(s), a safe raster base64 data URI,
 * or a script-free utf8 SVG data URI.
 */
export function sanitizeImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const lower = trimmed.toLowerCase();
  if (SAFE_RASTER_DATA_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return trimmed;
  }

  if (lower.startsWith('data:image/svg+xml;utf8,')) {
    try {
      const decoded = decodeURIComponent(trimmed.slice('data:image/svg+xml;utf8,'.length));
      if (!UNSAFE_SVG_PATTERN.test(decoded)) {
        return trimmed;
      }
    } catch {
      return '';
    }
    return '';
  }

  return sanitizeExternalUrl(trimmed);
}
