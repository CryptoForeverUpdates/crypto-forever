/**
 * ResearchSection.tsx
 *
 * Crypto Research Briefings — three-tier content access:
 *
 *   Tier 1 — Public index (everyone):
 *     Title, project name, last-updated date, teaser (≤280 chars), disclaimer.
 *     No auth required.
 *
 *   Tier 2 — Full briefing (authenticated Agent ID holders only):
 *     All fields: overview, utility, token info, ecosystem, risks, source links.
 *     Backend enforces this gate — session.agentIdHandle !== null.
 *
 *   Tier 3 — Unauthenticated or no Agent ID → prompt to connect / get Agent ID.
 *
 * DISCLAIMER (non-negotiable, displayed on every view):
 *   "This content is informational only and is not financial advice.
 *    No price predictions are made. Always do your own research (DYOR)."
 */
import { useCallback, useEffect, useReducer, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  Shield,
} from 'lucide-react';
import type { SessionState } from '../hooks/useSession';
import { AdminResearchEditor, type UncertaintyLabel } from './AdminResearchEditor';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

const DISCLAIMER =
  'This content is informational only and is not financial advice. ' +
  'No price predictions are made. Always do your own research (DYOR).';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ResearchIndexEntry {
  slug:             string;
  title:            string;
  projectName:      string;
  lastUpdated:      string;
  updatedAt:        number;
  uncertaintyLabel: UncertaintyLabel;
  requiresAgentId?: boolean;
  teaser:           string;
  disclaimer:       string;
}

interface SourceLink {
  label: string;
  url:   string;
}

interface ResearchFull {
  slug:             string;
  title:            string;
  projectName:      string;
  lastUpdated:      string;
  uncertaintyLabel: UncertaintyLabel;
  overview:         string;
  utility:          string | null;
  tokenInfo:        { symbol: string; chain: string; contract?: string } | null;
  ecosystem:        string | null;
  risks:            string;
  sourceLinks:      SourceLink[];
}

function UncertaintyBadge({ label }: { label: UncertaintyLabel }) {
  const styles: Record<UncertaintyLabel, { cls: string; hint: string }> = {
    Fact: {
      cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
      hint: 'Verified against primary documentation or on-chain data',
    },
    Estimate: {
      cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
      hint: 'Analytical estimate or partial data — not a guaranteed fact',
    },
    Unknown: {
      cls: 'border-slate-600/60 bg-slate-800/80 text-slate-300',
      hint: 'Unverified or incomplete information — treat with caution',
    },
  };
  const cfg = styles[label] ?? styles.Unknown;
  return (
    <span
      title={cfg.hint}
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${cfg.cls}`}
    >
      {label}
    </span>
  );
}

// ─── Disclaimer banner ────────────────────────────────────────────────────────

function DisclaimerBanner() {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200"
    >
      <Shield className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
      <p>{DISCLAIMER}</p>
    </div>
  );
}

// ─── Index card ───────────────────────────────────────────────────────────────

interface IndexCardProps {
  entry:    ResearchIndexEntry;
  hasAgent: boolean;
  onSelect: (slug: string) => void;
}

function IndexCard({ entry, hasAgent, onSelect }: IndexCardProps) {
  const isOpenAccess = entry.requiresAgentId === false;
  const canRead = hasAgent || isOpenAccess;

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d]/95 p-5 shadow-lg shadow-slate-950/40 transition hover:border-emerald-500/30">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="inline-block rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              {entry.projectName}
            </span>
            <UncertaintyBadge label={entry.uncertaintyLabel} />
            {isOpenAccess && (
              <span className="inline-block rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                Public Access
              </span>
            )}
          </div>
          <h3 className="text-base font-bold text-white">{entry.title}</h3>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Calendar className="h-3.5 w-3.5" />
          <span>Updated {entry.lastUpdated}</span>
        </div>
      </div>

      <p className="mb-4 text-sm leading-relaxed text-slate-300">{entry.teaser}</p>

      {canRead ? (
        <button
          type="button"
          onClick={() => onSelect(entry.slug)}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
        >
          <BookOpen className="h-4 w-4" />
          Read Full Briefing
        </button>
      ) : (
        <div className="inline-flex items-center gap-2 rounded-xl border border-slate-700/60 bg-slate-800/40 px-4 py-2 text-sm text-slate-400">
          <Shield className="h-4 w-4 text-slate-500" />
          Agent ID required to read full briefing
        </div>
      )}
    </div>
  );
}

// ─── Full briefing view ───────────────────────────────────────────────────────

interface BriefingSection {
  heading:  string;
  content:  string | null;
  icon:     React.ReactNode;
}

function SectionBlock({ heading, content, icon }: BriefingSection) {
  if (!content) return null;
  return (
    <div className="rounded-2xl border border-slate-800/80 bg-[#0b152d]/95 p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-emerald-400">{icon}</span>
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">{heading}</h3>
      </div>
      <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200">{content}</p>
    </div>
  );
}

function FullBriefing({
  entry,
  onBack,
}: {
  entry:  ResearchFull;
  onBack: () => void;
}) {
  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to research index
      </button>

      <DisclaimerBanner />

      {/* Header */}
      <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0b1630] to-[#071124] p-6">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="inline-block rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            {entry.projectName}
          </span>
          <UncertaintyBadge label={entry.uncertaintyLabel} />
        </div>
        <h2 className="text-xl font-extrabold text-white">{entry.title}</h2>
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
          <Calendar className="h-3.5 w-3.5" />
          <span>Last updated: {entry.lastUpdated}</span>
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          Classification: <strong className="text-slate-200">{entry.uncertaintyLabel}</strong> —{' '}
          {entry.uncertaintyLabel === 'Fact'
            ? 'Verified against primary documentation or on-chain data.'
            : entry.uncertaintyLabel === 'Estimate'
              ? 'Analytical estimate or partial data; not a confirmed fact.'
              : 'Unverified or incomplete information; treat with caution.'}
        </p>
        {entry.tokenInfo && (
          <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-slate-700/60 bg-slate-800/40 px-3 py-1.5 text-xs text-slate-300">
            <span className="font-mono font-bold text-emerald-300">{entry.tokenInfo.symbol}</span>
            <span className="text-slate-500">·</span>
            <span>{entry.tokenInfo.chain}</span>
            {entry.tokenInfo.contract && (
              <>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-[10px] text-slate-400">{entry.tokenInfo.contract}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Content sections */}
      <SectionBlock
        heading="Overview"
        content={entry.overview}
        icon={<FileText className="h-4 w-4" />}
      />
      <SectionBlock
        heading="Utility"
        content={entry.utility}
        icon={<Info className="h-4 w-4" />}
      />
      <SectionBlock
        heading="Ecosystem"
        content={entry.ecosystem}
        icon={<BookOpen className="h-4 w-4" />}
      />

      {/* Risks — required field, always shown */}
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5">
        <div className="mb-3 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-rose-400" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-rose-300">Risks</h3>
        </div>
        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200">{entry.risks}</p>
      </div>

      {/* Source links */}
      {entry.sourceLinks.length > 0 && (
        <div className="rounded-2xl border border-slate-800/80 bg-[#0b152d]/95 p-5">
          <div className="mb-3 flex items-center gap-2">
            <ExternalLink className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-300">Sources</h3>
          </div>
          <ul className="space-y-2">
            {entry.sourceLinks.map((link) => (
              <li key={link.url}>
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-emerald-300 underline-offset-2 hover:underline"
                >
                  {link.label}
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─── Main hook ────────────────────────────────────────────────────────────────

type IndexState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; entries: ResearchIndexEntry[] }
  | { status: 'error'; message: string };

type BriefingState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; entry: ResearchFull }
  | { status: 'error'; message: string };

// ─── Main component ───────────────────────────────────────────────────────────

interface ResearchSectionProps {
  session: SessionState;
}

export function ResearchSection({ session }: ResearchSectionProps) {
  const [indexState, setIndexState] = useReducer(
    (_: IndexState, next: IndexState) => next,
    { status: 'idle' },
  );
  const [briefingState, setBriefingState] = useReducer(
    (_: BriefingState, next: BriefingState) => next,
    { status: 'idle' },
  );
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const hasAgentId = !session.loading && !!session.agentIdHandle;

  // Fetch public index
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setIndexState({ status: 'loading' });

    fetch(`${API_BASE}/api/research`, { signal: controller.signal })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          setIndexState({ status: 'error', message: `Could not load research index (${res.status}).` });
          return;
        }
        const data = (await res.json()) as { entries: ResearchIndexEntry[] };
        setIndexState({ status: 'ok', entries: data.entries });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setIndexState({ status: 'error', message: 'Could not reach server. Check your connection.' });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [tick]);

  const selectedIndexEntry =
    indexState.status === 'ok'
      ? indexState.entries.find((e) => e.slug === selectedSlug)
      : undefined;
  const canOpenSelected = Boolean(
    selectedSlug && (hasAgentId || selectedIndexEntry?.requiresAgentId === false),
  );

  // Fetch full briefing when a slug is selected and accessible
  useEffect(() => {
    if (!selectedSlug || !canOpenSelected) return;

    let cancelled = false;
    const controller = new AbortController();
    setBriefingState({ status: 'loading' });

    fetch(`${API_BASE}/api/research/${encodeURIComponent(selectedSlug)}`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          setBriefingState({
            status: 'error',
            message: body.error ?? `Could not load briefing (${res.status}).`,
          });
          return;
        }
        const data = (await res.json()) as { entry: ResearchFull };
        setBriefingState({ status: 'ok', entry: data.entry });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setBriefingState({ status: 'error', message: 'Could not reach server. Check your connection.' });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedSlug, canOpenSelected]);

  const handleSelectEntry = useCallback((slug: string) => {
    setSelectedSlug(slug);
    setBriefingState({ status: 'idle' });
  }, []);

  const handleBack = useCallback(() => {
    setSelectedSlug(null);
    setBriefingState({ status: 'idle' });
  }, []);

  // ── Full briefing view ─────────────────────────────────────────────────────
  if (selectedSlug && canOpenSelected) {
    if (briefingState.status === 'loading' || briefingState.status === 'idle') {
      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to research index
          </button>
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
          </div>
        </div>
      );
    }

    if (briefingState.status === 'error') {
      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to research index
          </button>
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 text-sm text-rose-200"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold">Could not load briefing</p>
              <p className="mt-1 text-rose-200/80">{briefingState.message}</p>
              <button
                type="button"
                onClick={() => setBriefingState({ status: 'idle' })}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry
              </button>
            </div>
          </div>
        </div>
      );
    }

    return <FullBriefing entry={briefingState.entry} onBack={handleBack} />;
  }

  // ── Public index view ──────────────────────────────────────────────────────
  return (
    <section aria-labelledby="research-heading" className="space-y-6">
      {/* Hero */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0b1630] via-[#0a142a] to-[#071124] p-6 shadow-xl shadow-slate-950/50 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <BookOpen className="h-3.5 w-3.5" />
            {hasAgentId ? 'Agent ID · Full Access' : 'Public Index · Free Access'}
          </div>
          <h1
            id="research-heading"
            className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
          >
            Crypto Research Briefings
          </h1>
          <p className="max-w-2xl text-sm text-slate-400">
            Structured research on blockchain projects, protocols, and ecosystems.
            {hasAgentId
              ? ' Your Agent ID grants access to full briefings.'
              : ' Connect a verified Agent ID wallet to unlock full briefings.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setTick((t) => t + 1)}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* Disclaimer — always shown */}
      <DisclaimerBanner />

      {/* Admin Research Studio — visible only when backend session has isAdmin */}
      {!session.loading && session.isAdmin && (
        <AdminResearchEditor onChanged={() => setTick((t) => t + 1)} />
      )}

      {/* Gate notice for non-Agent-ID users */}
      {!session.loading && !hasAgentId && (
        <div className="flex items-start gap-3 rounded-xl border border-slate-700/60 bg-slate-800/40 p-4 text-sm text-slate-300">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <p>
            {session.address
              ? 'Your wallet is connected but does not hold a verified Agent ID. Mint your Agent ID on BNB Chain to unlock full research briefings.'
              : 'Connect a wallet with a verified BNB Chain Agent ID to read full research briefings.'}
          </p>
        </div>
      )}

      {/* Loading state */}
      {indexState.status === 'loading' && (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-slate-800/60 bg-slate-800/30"
            />
          ))}
        </div>
      )}

      {/* Error state */}
      {indexState.status === 'error' && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold">Could not load research briefings</p>
            <p className="mt-1 text-rose-200/80">{indexState.message}</p>
            <button
              type="button"
              onClick={() => setTick((t) => t + 1)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {indexState.status === 'ok' && indexState.entries.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-800 py-16 text-center">
          <BookOpen className="mx-auto mb-3 h-8 w-8 text-slate-600" />
          <p className="text-sm font-medium text-slate-400">No research briefings published yet.</p>
          <p className="mt-1 text-xs text-slate-500">Check back soon.</p>
        </div>
      )}

      {/* Entry cards */}
      {indexState.status === 'ok' && indexState.entries.length > 0 && (
        <div className="space-y-4">
          {indexState.entries.map((entry) => (
            <IndexCard
              key={entry.slug}
              entry={entry}
              hasAgent={hasAgentId}
              onSelect={handleSelectEntry}
            />
          ))}
        </div>
      )}
    </section>
  );
}
