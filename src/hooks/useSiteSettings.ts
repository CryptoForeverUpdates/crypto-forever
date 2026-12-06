/**
 * useSiteSettings — fetches public announcements & website display settings from GET /api/settings.
 * Falls back cleanly to defaults when the backend is unavailable.
 */
import { useCallback, useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export interface SiteSettings {
  marketPageSize: 25 | 50 | 100;
  marketShowGainersLosers: boolean;
  marketShowSparklines: boolean;
  heroTitle: string;
  heroSubtitle: string;
  announcementText: string;
  updatedAt: string | null;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  marketPageSize: 25,
  marketShowGainersLosers: true,
  marketShowSparklines: true,
  heroTitle: 'Discover Crypto Intelligence with Agent ID',
  heroSubtitle:
    'Track public cryptocurrency markets, follow curated Events & News, and verify your on-chain BNB Chain Agent ID without fees or payments.',
  announcementText: '',
  updatedAt: null,
};

export function useSiteSettings(): { settings: SiteSettings; refresh: () => void } {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    fetch(`${API_BASE}/api/settings`, { signal: controller.signal })
      .then(async (res) => {
        if (cancelled || !res.ok) return;
        const data = (await res.json()) as { settings?: Partial<SiteSettings> };
        if (cancelled || !data.settings) return;
        const rawSize = data.settings.marketPageSize;
        const marketPageSize: 25 | 50 | 100 =
          rawSize === 25 || rawSize === 50 || rawSize === 100
            ? rawSize
            : DEFAULT_SITE_SETTINGS.marketPageSize;

        setSettings({
          marketPageSize,
          marketShowGainersLosers:
            data.settings.marketShowGainersLosers ?? DEFAULT_SITE_SETTINGS.marketShowGainersLosers,
          marketShowSparklines:
            data.settings.marketShowSparklines ?? DEFAULT_SITE_SETTINGS.marketShowSparklines,
          heroTitle: data.settings.heroTitle || DEFAULT_SITE_SETTINGS.heroTitle,
          heroSubtitle: data.settings.heroSubtitle || DEFAULT_SITE_SETTINGS.heroSubtitle,
          announcementText: data.settings.announcementText ?? '',
          updatedAt: data.settings.updatedAt ?? null,
        });
      })
      .catch(() => {
        // Keep safe defaults if backend is offline
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [tick]);

  return { settings, refresh };
}
