/**
 * AdminSettingsPanel — Admin-only editor for public announcements and site content settings.
 * Persists via PATCH /api/admin/settings (protected by requireAuth + requireAdmin).
 */
import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Save, SlidersHorizontal } from 'lucide-react';
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from '../hooks/useSiteSettings';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

interface AdminSettingsPanelProps {
  onSettingsChanged?: () => void;
}

export function AdminSettingsPanel({ onSettingsChanged }: AdminSettingsPanelProps) {
  const [form, setForm] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/api/settings`)
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) throw new Error(`Failed to load settings (${res.status}).`);
        const data = (await res.json()) as { settings?: SiteSettings };
        if (!cancelled && data.settings) {
          setForm(data.settings);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load site settings.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const res = await fetch(`${API_BASE}/api/admin/settings`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          announcementText: form.announcementText,
          heroTitle: form.heroTitle,
          heroSubtitle: form.heroSubtitle,
          marketPageSize: form.marketPageSize,
          marketShowGainersLosers: form.marketShowGainersLosers,
          marketShowSparklines: form.marketShowSparklines,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to save settings (${res.status}).`);
      }
      const data = (await res.json()) as { settings: SiteSettings };
      setForm(data.settings);
      setSavedMsg('Website announcements and content settings saved.');
      onSettingsChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-5 rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5"
    >
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Website Content &amp; Announcements
        </div>
        <h2 className="mt-1 text-lg font-bold text-white">Site Settings</h2>
        <p className="text-xs text-slate-400">
          Manage the public website announcement banner, hero copy, and default market table display.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{savedMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label
              htmlFor="setting-announcement"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Website Announcement Banner (leave blank to hide)
            </label>
            <input
              id="setting-announcement"
              type="text"
              maxLength={240}
              value={form.announcementText}
              onChange={(e) => setForm((f) => ({ ...f, announcementText: e.target.value }))}
              placeholder="e.g. BNB Chain Agent ID Hackathon submissions close December 9, 2026."
              className="w-full rounded-xl border border-slate-700 bg-[#071024] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setting-hero-title"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Homepage Hero Title
            </label>
            <input
              id="setting-hero-title"
              type="text"
              required
              maxLength={120}
              value={form.heroTitle}
              onChange={(e) => setForm((f) => ({ ...f, heroTitle: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-[#071024] px-3.5 py-2.5 text-sm text-white focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setting-hero-subtitle"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Homepage Hero Subtitle
            </label>
            <textarea
              id="setting-hero-subtitle"
              rows={2}
              required
              maxLength={280}
              value={form.heroSubtitle}
              onChange={(e) => setForm((f) => ({ ...f, heroSubtitle: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-[#071024] px-3.5 py-2.5 text-sm text-white focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-[#071024] p-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="setting-page-size"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Default Market Page Size
              </label>
              <select
                id="setting-page-size"
                value={form.marketPageSize}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    marketPageSize: Number(e.target.value) as 25 | 50 | 100,
                  }))
                }
                className="w-full rounded-xl border border-slate-700 bg-[#0b152d] px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
              >
                <option value={25}>25 coins</option>
                <option value={50}>50 coins</option>
                <option value={100}>100 coins</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-200">
              <input
                type="checkbox"
                checked={form.marketShowGainersLosers}
                onChange={(e) =>
                  setForm((f) => ({ ...f, marketShowGainersLosers: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-emerald-500"
              />
              Show Top Gainers &amp; Losers
            </label>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-200">
              <input
                type="checkbox"
                checked={form.marketShowSparklines}
                onChange={(e) =>
                  setForm((f) => ({ ...f, marketShowSparklines: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-emerald-500"
              />
              Show 7d Sparklines
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? 'Saving…' : 'Save Settings'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
