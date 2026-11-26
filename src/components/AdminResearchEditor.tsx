/**
 * AdminResearchEditor.tsx
 *
 * Admin-only editorial studio for Crypto Research Briefings.
 * Rendered ONLY when `session.isAdmin` is true on the frontend, and every
 * mutation is enforced server-side via [requireAuth, requireAdmin] on
 * /api/admin/research.
 *
 * Supports:
 *   - Listing all briefings (draft, published, archived/deactivated)
 *   - Creating and editing briefings with Fact / Estimate / Unknown labels
 *   - Publishing, unpublishing (to draft), deactivating (to archived), and deleting
 *   - Client-side input & URL validation before submitting
 */
import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export type UncertaintyLabel = 'Fact' | 'Estimate' | 'Unknown';
export type ResearchStatus = 'draft' | 'published' | 'archived';

interface SourceLink {
  label: string;
  url: string;
}

interface AdminResearchEntry {
  id: number;
  slug: string;
  title: string;
  projectName: string;
  overview: string;
  utility: string | null;
  tokenInfo: { symbol?: string; chain?: string; contract?: string } | null;
  ecosystem: string | null;
  risks: string;
  sourceLinks: SourceLink[];
  lastUpdated: string;
  uncertaintyLabel: UncertaintyLabel;
  status: ResearchStatus;
  requiresAgentId?: boolean;
  createdAt: number;
  updatedAt: number;
}

interface AdminResearchEditorProps {
  onChanged: () => void;
}

const SLUG_RE = /^[a-z0-9-]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase().startsWith('javascript:') || trimmed.toLowerCase().startsWith('data:')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

interface FormState {
  slug: string;
  title: string;
  projectName: string;
  overview: string;
  utility: string;
  ecosystem: string;
  tokenSymbol: string;
  tokenChain: string;
  tokenContract: string;
  risks: string;
  lastUpdated: string;
  uncertaintyLabel: UncertaintyLabel;
  status: ResearchStatus;
  requiresAgentId: boolean;
  sourceLinks: SourceLink[];
}

function emptyForm(): FormState {
  return {
    slug: '',
    title: '',
    projectName: '',
    overview: '',
    utility: '',
    ecosystem: '',
    tokenSymbol: '',
    tokenChain: '',
    tokenContract: '',
    risks: '',
    lastUpdated: todayIsoDate(),
    uncertaintyLabel: 'Unknown',
    status: 'draft',
    requiresAgentId: true,
    sourceLinks: [],
  };
}

function entryToForm(entry: AdminResearchEntry): FormState {
  return {
    slug: entry.slug,
    title: entry.title,
    projectName: entry.projectName,
    overview: entry.overview,
    utility: entry.utility ?? '',
    ecosystem: entry.ecosystem ?? '',
    tokenSymbol: entry.tokenInfo?.symbol ?? '',
    tokenChain: entry.tokenInfo?.chain ?? '',
    tokenContract: entry.tokenInfo?.contract ?? '',
    risks: entry.risks,
    lastUpdated: entry.lastUpdated,
    uncertaintyLabel: entry.uncertaintyLabel,
    status: entry.status,
    requiresAgentId: entry.requiresAgentId !== false,
    sourceLinks: entry.sourceLinks.length > 0 ? entry.sourceLinks : [],
  };
}

export function AdminResearchEditor({ onChanged }: AdminResearchEditorProps) {
  const [entries, setEntries] = useState<AdminResearchEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busySlug, setBusySlug] = useState<string | null>(null);

  const fetchAdminEntries = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/research`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to load admin research (${res.status}).`);
      }
      const data = (await res.json()) as { entries: AdminResearchEntry[] };
      setEntries(data.entries);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load admin research.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    fetch(`${API_BASE}/api/admin/research`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `Failed to load admin research (${res.status}).`);
        }
        const data = (await res.json()) as { entries: AdminResearchEntry[] };
        setEntries(data.entries);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load admin research.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const openCreate = () => {
    setEditingSlug(null);
    setForm(emptyForm());
    setFormError(null);
    setActionMessage(null);
    setFormOpen(true);
  };

  const openEdit = (entry: AdminResearchEntry) => {
    setEditingSlug(entry.slug);
    setForm(entryToForm(entry));
    setFormError(null);
    setActionMessage(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingSlug(null);
    setFormError(null);
  };

  const addSourceLink = () => {
    if (form.sourceLinks.length >= 20) return;
    setForm((prev) => ({
      ...prev,
      sourceLinks: [...prev.sourceLinks, { label: '', url: '' }],
    }));
  };

  const updateSourceLink = (index: number, field: 'label' | 'url', value: string) => {
    setForm((prev) => ({
      ...prev,
      sourceLinks: prev.sourceLinks.map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      ),
    }));
  };

  const removeSourceLink = (index: number) => {
    setForm((prev) => ({
      ...prev,
      sourceLinks: prev.sourceLinks.filter((_, i) => i !== index),
    }));
  };

  const validateForm = (): string | null => {
    if (!editingSlug) {
      const slug = form.slug.trim();
      if (!slug || slug.length > 100 || !SLUG_RE.test(slug)) {
        return 'Slug must be 1–100 lowercase letters, numbers, or hyphens.';
      }
    }
    if (!form.title.trim() || form.title.trim().length > 200) {
      return 'Title is required (max 200 characters).';
    }
    if (!form.projectName.trim() || form.projectName.trim().length > 200) {
      return 'Project name is required (max 200 characters).';
    }
    if (!form.overview.trim() || form.overview.trim().length > 10_000) {
      return 'Overview is required (max 10,000 characters).';
    }
    if (!form.risks.trim() || form.risks.trim().length > 5_000) {
      return 'Risks field is required (max 5,000 characters).';
    }
    if (!DATE_RE.test(form.lastUpdated.trim())) {
      return 'Last updated must be in YYYY-MM-DD format.';
    }
    if ((form.tokenSymbol.trim() && !form.tokenChain.trim()) || (!form.tokenSymbol.trim() && form.tokenChain.trim())) {
      return 'Provide both Token Symbol and Token Chain, or leave both blank.';
    }
    for (const link of form.sourceLinks) {
      if (!link.label.trim() || link.label.trim().length > 100) {
        return 'Every source link must have a label (max 100 characters).';
      }
      if (!isSafeHttpUrl(link.url)) {
        return `Invalid source URL "${link.url}". Only http:// and https:// URLs are allowed.`;
      }
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setActionMessage(null);

    const validationError = validateForm();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const tokenInfo =
      form.tokenSymbol.trim() && form.tokenChain.trim()
        ? {
            symbol: form.tokenSymbol.trim(),
            chain: form.tokenChain.trim(),
            ...(form.tokenContract.trim() ? { contract: form.tokenContract.trim() } : {}),
          }
        : undefined;

    const cleanLinks = form.sourceLinks.map((l) => ({
      label: l.label.trim(),
      url: l.url.trim(),
    }));

    const payload: Record<string, unknown> = {
      title: form.title.trim(),
      project_name: form.projectName.trim(),
      overview: form.overview.trim(),
      risks: form.risks.trim(),
      last_updated: form.lastUpdated.trim(),
      uncertainty_label: form.uncertaintyLabel,
      status: form.status,
      requires_agent_id: form.requiresAgentId,
      ...(form.utility.trim() ? { utility: form.utility.trim() } : {}),
      ...(form.ecosystem.trim() ? { ecosystem: form.ecosystem.trim() } : {}),
      ...(tokenInfo ? { token_info: tokenInfo } : {}),
      ...(cleanLinks.length > 0 ? { source_links: cleanLinks } : {}),
    };

    if (!editingSlug) {
      payload['slug'] = form.slug.trim();
    }

    setSubmitting(true);
    try {
      const url = editingSlug
        ? `${API_BASE}/api/admin/research/${encodeURIComponent(editingSlug)}`
        : `${API_BASE}/api/admin/research`;
      const res = await fetch(url, {
        method: editingSlug ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Request failed (${res.status}).`);
      }

      setActionMessage(
        editingSlug
          ? `Updated "${form.title.trim()}".`
          : `Created "${form.title.trim()}" (${form.status}).`,
      );
      closeForm();
      await fetchAdminEntries();
      onChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save research briefing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (slug: string, nextStatus: ResearchStatus) => {
    setBusySlug(slug);
    setActionMessage(null);
    setLoadError(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/research/${encodeURIComponent(slug)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to update status (${res.status}).`);
      }
      setActionMessage(`Briefing "${slug}" set to ${nextStatus}.`);
      await fetchAdminEntries();
      onChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusySlug(null);
    }
  };

  const handleDelete = async (slug: string) => {
    if (!window.confirm(`Permanently delete research briefing "${slug}"?`)) return;
    setBusySlug(slug);
    setActionMessage(null);
    setLoadError(null);
    try {
      const res = await fetch(`${API_BASE}/api/admin/research/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok && res.status !== 204) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to delete (${res.status}).`);
      }
      setActionMessage(`Deleted briefing "${slug}".`);
      await fetchAdminEntries();
      onChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusySlug(null);
    }
  };

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-[#0b152d]/95 p-5 shadow-xl shadow-slate-950/50 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-amber-200">
              Admin Research Studio
            </h2>
            <p className="text-xs text-slate-400">
              Create, edit, publish, unpublish, or deactivate research briefings. Backend-enforced.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchAdminEntries()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-600 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" />
            New Briefing
          </button>
        </div>
      </div>

      {/* Feedback banners */}
      {actionMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{actionMessage}</span>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Create / Edit Form */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-xl border border-slate-700/80 bg-[#071024] p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              {editingSlug ? `Edit Briefing: ${editingSlug}` : 'Create Research Briefing'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close editor"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Slug * <span className="font-normal text-slate-500">(lowercase, hyphens)</span>
              </label>
              <input
                type="text"
                value={form.slug}
                disabled={editingSlug !== null}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
                placeholder="bnb-greenfield-briefing"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white disabled:opacity-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Project Name *
              </label>
              <input
                type="text"
                value={form.projectName}
                onChange={(e) => setForm((p) => ({ ...p, projectName: e.target.value }))}
                placeholder="BNB Greenfield"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-300">Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Decentralized Storage Architecture Overview"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Uncertainty Label *
              </label>
              <select
                value={form.uncertaintyLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, uncertaintyLabel: e.target.value as UncertaintyLabel }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              >
                <option value="Fact">Fact — Verified from primary sources</option>
                <option value="Estimate">Estimate — Analytical interpretation / partial data</option>
                <option value="Unknown">Unknown — Unverified or incomplete data</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Last Updated *
                </label>
                <input
                  type="date"
                  value={form.lastUpdated}
                  onChange={(e) => setForm((p) => ({ ...p, lastUpdated: e.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">Status</label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, status: e.target.value as ResearchStatus }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value="draft">Draft (hidden)</option>
                  <option value="published">Published (live)</option>
                  <option value="archived">Archived (deactivated)</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Overview * <span className="font-normal text-slate-500">(first 280 chars used as public teaser)</span>
            </label>
            <textarea
              rows={3}
              value={form.overview}
              onChange={(e) => setForm((p) => ({ ...p, overview: e.target.value }))}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Utility <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={form.utility}
                onChange={(e) => setForm((p) => ({ ...p, utility: e.target.value }))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Ecosystem <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <textarea
                rows={2}
                value={form.ecosystem}
                onChange={(e) => setForm((p) => ({ ...p, ecosystem: e.target.value }))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Token Symbol <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                type="text"
                value={form.tokenSymbol}
                onChange={(e) => setForm((p) => ({ ...p, tokenSymbol: e.target.value }))}
                placeholder="BNB"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Chain <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                type="text"
                value={form.tokenChain}
                onChange={(e) => setForm((p) => ({ ...p, tokenChain: e.target.value }))}
                placeholder="BNB Smart Chain"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Contract <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <input
                type="text"
                value={form.tokenContract}
                onChange={(e) => setForm((p) => ({ ...p, tokenContract: e.target.value }))}
                placeholder="0x..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-rose-300">
              Risks * <span className="font-normal text-slate-500">(mandatory; no price predictions)</span>
            </label>
            <textarea
              rows={2}
              value={form.risks}
              onChange={(e) => setForm((p) => ({ ...p, risks: e.target.value }))}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
          </div>

          {/* Access Control */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <input
              type="checkbox"
              checked={form.requiresAgentId}
              onChange={(e) => setForm((p) => ({ ...p, requiresAgentId: e.target.checked }))}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-400"
            />
            <div>
              <span className="block text-xs font-semibold text-white">
                Require verified Agent ID for full briefing
              </span>
              <span className="block text-[11px] text-slate-400">
                Enabled (recommended): only authenticated Agent ID holders can read the full briefing; visitors see a 280-char teaser.
              </span>
            </div>
          </label>

          {/* Source links */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">Source Links (https://)</span>
              <button
                type="button"
                onClick={addSourceLink}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300"
              >
                + Add Source
              </button>
            </div>
            {form.sourceLinks.map((link, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={link.label}
                  onChange={(e) => updateSourceLink(idx, 'label', e.target.value)}
                  placeholder="Label (e.g. Official Docs)"
                  className="w-1/3 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="url"
                  value={link.url}
                  onChange={(e) => updateSourceLink(idx, 'url', e.target.value)}
                  placeholder="https://docs.bnbchain.org"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => removeSourceLink(idx)}
                  aria-label="Remove source link"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingSlug ? 'Save Changes' : 'Create Briefing'}
            </button>
          </div>
        </form>
      )}

      {/* Entries table / list */}
      {loading ? (
        <div className="flex items-center justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
        </div>
      ) : entries.length === 0 ? (
        <p className="text-xs text-slate-400">No research briefings in database.</p>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => {
            const isBusy = busySlug === entry.slug;
            return (
              <div
                key={entry.slug}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#071024] px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-xs font-bold text-white">{entry.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        entry.status === 'published'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : entry.status === 'archived'
                            ? 'bg-slate-700/60 text-slate-400'
                            : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {entry.status}
                    </span>
                    <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                      {entry.uncertaintyLabel}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        entry.requiresAgentId === false
                          ? 'border border-sky-500/30 bg-sky-500/10 text-sky-300'
                          : 'border border-purple-500/30 bg-purple-500/10 text-purple-300'
                      }`}
                    >
                      {entry.requiresAgentId === false ? 'Public Full Access' : 'Agent ID Gated'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                    /{entry.slug} · Updated {entry.lastUpdated}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => openEdit(entry)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-50"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>

                  {entry.status !== 'published' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleStatusChange(entry.slug, 'published')}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                    >
                      <Eye className="h-3 w-3" />
                      Publish
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleStatusChange(entry.slug, 'draft')}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                    >
                      <EyeOff className="h-3 w-3" />
                      Unpublish
                    </button>
                  )}

                  {entry.status !== 'archived' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleStatusChange(entry.slug, 'archived')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:text-slate-200 disabled:opacity-50"
                    >
                      <Archive className="h-3 w-3" />
                      Deactivate
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDelete(entry.slug)}
                    aria-label={`Delete ${entry.slug}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
