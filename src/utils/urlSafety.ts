const TELEGRAM_MEDIA_PROXY_PATH_RE = /^\/api\/media\/telegram\/[A-Za-z0-9_-]{8,200}$/;

/**
 * Returns true strictly for internal Telegram media proxy paths (/api/media/telegram/:fileId).
 */
export function isTelegramMediaPath(rawUrl: string): boolean {
  return TELEGRAM_MEDIA_PROXY_PATH_RE.test(rawUrl.trim());
}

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
 * Validates that an image URL is http(s) or an internal Telegram media proxy path
 * (/api/media/telegram/:fileId). Matches backend validation rules: rejects data URLs,
 * javascript: URLs, and arbitrary relative paths.
 */
export function sanitizeImageUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  if (TELEGRAM_MEDIA_PROXY_PATH_RE.test(trimmed)) {
    return trimmed;
  }

  return sanitizeExternalUrl(trimmed);
}
