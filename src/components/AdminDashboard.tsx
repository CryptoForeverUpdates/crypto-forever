import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  LayoutDashboard,
  Loader2,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  EditorialPost,
  PostCategory,
  PostFormValues,
  PostStatus,
} from '../types/eventsNews';
import type { SessionState } from '../hooks/useSession';
import { formatDateTime } from '../utils/formatters';
import { PostEditorModal } from './PostEditorModal';
import { AdminResearchEditor } from './AdminResearchEditor';
import { AdminActivityDashboard } from './AdminActivityDashboard';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

type AdminTab = 'overview' | 'posts' | 'events-news' | 'research' | 'activity';

interface AdminResearchSummary {
  id: number;
  slug: string;
  title: string;
  projectName: string;
  status: 'draft' | 'published' | 'archived';
  requiresAgentId?: boolean;
  lastUpdated: string;
  updatedAt: number;
}

interface ApiPostRow {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  image_url: string | null;
  external_url: string | null;
  external_link_label: string | null;
  event_date: string | null;
  status: 'draft' | 'published';
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

function mapApiPost(p: ApiPostRow): EditorialPost {
  return {
    id: p.id,
    title: p.title,
    category: p.category as PostCategory,
    summary: p.summary,
    content: p.content,
    imageUrl: p.image_url ?? '',
    externalUrl: p.external_url ?? '',
    externalLinkLabel: p.external_link_label ?? 'Open External Resource',
    eventDate: p.event_date ?? '',
    status: p.status,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
    publishedAt: p.published_at,
  };
}

interface AdminDashboardProps {
  session: SessionState;
  onContentChanged?: () => void;
}

const PAGE_SIZE = 10;

export function AdminDashboard({ session, onContentChanged }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  const [posts, setPosts] = useState<EditorialPost[]>([]);
  const [research, setResearch] = useState<AdminResearchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Table state (shared for Posts & Events & News, reset on tab change)
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | PostCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | PostStatus>('all');
  const [page, setPage] = useState(1);

  // Post editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<EditorialPost | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fetchAllAdminData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [postsRes, researchRes] = await Promise.all([
        fetch(`${API_BASE}/api/admin/posts`, { credentials: 'include' }),
        fetch(`${API_BASE}/api/admin/research`, { credentials: 'include' }),
      ]);

      if (!postsRes.ok) {
        const body = (await postsRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to load admin posts (${postsRes.status}).`);
      }
      if (!researchRes.ok) {
        const body = (await researchRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to load admin research (${researchRes.status}).`);
      }

      const postsData = (await postsRes.json()) as { posts: ApiPostRow[] };
      const researchData = (await researchRes.json()) as { entries: AdminResearchSummary[] };

      setPosts(postsData.posts.map(mapApiPost));
      setResearch(researchData.entries);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load admin content.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    Promise.all([
      fetch(`${API_BASE}/api/admin/posts`, {
        credentials: 'include',
        signal: controller.signal,
      }),
      fetch(`${API_BASE}/api/admin/research`, {
        credentials: 'include',
        signal: controller.signal,
      }),
    ])
      .then(async ([postsRes, researchRes]) => {
        if (cancelled) return;
        if (!postsRes.ok) {
          const body = (await postsRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `Failed to load admin posts (${postsRes.status}).`);
        }
        if (!researchRes.ok) {
          const body = (await researchRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? `Failed to load admin research (${researchRes.status}).`);
        }
        const postsData = (await postsRes.json()) as { posts: ApiPostRow[] };
        const researchData = (await researchRes.json()) as { entries: AdminResearchSummary[] };
        if (cancelled) return;
        setPosts(postsData.posts.map(mapApiPost));
        setResearch(researchData.entries);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load admin content.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const switchTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSearch('');
    setCategoryFilter('All');
    setStatusFilter('all');
    setPage(1);
    setConfirmDeleteId(null);
    setActionMessage(null);
    setActionError(null);
  };

  // Overview metrics
  const overviewStats = useMemo(() => {
    const publishedPosts = posts.filter((p) => p.status === 'published').length;
    const draftPosts = posts.filter((p) => p.status === 'draft').length;
    const eventsAndNews = posts.filter(
      (p) => p.category === 'Event' || p.category === 'News',
    ).length;
    const publishedResearch = research.filter((r) => r.status === 'published').length;
    const draftResearch = research.filter((r) => r.status === 'draft').length;

    const recentUpdates = [
      ...posts.map((p) => ({
        key: `post-${p.id}`,
        kind: p.category,
        title: p.title,
        status: p.status,
        updatedAtMs: Date.parse(p.updatedAt) || 0,
        updatedLabel: formatDateTime(p.updatedAt),
        targetTab: (p.category === 'Event' || p.category === 'News' ? 'events-news' : 'posts') as AdminTab,
      })),
      ...research.map((r) => ({
        key: `research-${r.slug}`,
        kind: 'Briefing',
        title: r.title,
        status: r.status,
        updatedAtMs: r.updatedAt * 1000,
        updatedLabel: r.lastUpdated,
        targetTab: 'research' as AdminTab,
      })),
    ]
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, 8);

    return {
      publishedPosts,
      draftPosts,
      eventsAndNews,
      totalResearch: research.length,
      publishedResearch,
      draftResearch,
      recentUpdates,
    };
  }, [posts, research]);

  // Filtered posts for Posts or Events & News tabs
  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (activeTab === 'events-news' && p.category !== 'Event' && p.category !== 'News') {
        return false;
      }
      if (categoryFilter !== 'All' && p.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'all' && p.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${p.title} ${p.summary} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, activeTab, categoryFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedPosts = filteredPosts.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  // Post CRUD handlers
  const handleSavePost = async (values: PostFormValues) => {
    setActionError(null);
    setActionMessage(null);
    const payload = {
      title: values.title,
      category: values.category,
      summary: values.summary,
      content: values.content,
      image_url: values.imageUrl || null,
      external_url: values.externalUrl || null,
      external_link_label: values.externalLinkLabel || null,
      event_date: values.eventDate || null,
      status: values.status,
    };

    try {
      const isEdit = Boolean(editingPost);
      const url = editingPost
        ? `${API_BASE}/api/admin/posts/${encodeURIComponent(editingPost.id)}`
        : `${API_BASE}/api/admin/posts`;

      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to save post (${res.status}).`);
      }

      setEditorOpen(false);
      setEditingPost(null);
      setActionMessage(
        isEdit ? `Updated "${values.title}".` : `Created "${values.title}" (${values.status}).`,
      );
      await fetchAllAdminData();
      onContentChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save post.');
    }
  };

  const handleTogglePublish = async (post: EditorialPost) => {
    setBusyId(post.id);
    setActionError(null);
    setActionMessage(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/admin/posts/${encodeURIComponent(post.id)}/toggle-publish`,
        {
          method: 'PATCH',
          credentials: 'include',
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to update status (${res.status}).`);
      }
      const nextStatus = post.status === 'published' ? 'draft' : 'published';
      setActionMessage(`"${post.title}" is now ${nextStatus}.`);
      await fetchAllAdminData();
      onContentChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to toggle publish status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePost = async (post: EditorialPost) => {
    setBusyId(post.id);
    setActionError(null);
    setActionMessage(null);
    try {
      const res = await fetch(
        `${API_BASE}/api/admin/posts/${encodeURIComponent(post.id)}`,
        {
          method: 'DELETE',
          credentials: 'include',
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Failed to delete post (${res.status}).`);
      }
      setConfirmDeleteId(null);
      setActionMessage(`Deleted "${post.title}".`);
      await fetchAllAdminData();
      onContentChanged?.();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete post.');
    } finally {
      setBusyId(null);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'posts', label: 'Posts', icon: FileText },
    { id: 'events-news', label: 'Events & News', icon: Newspaper },
    { id: 'research', label: 'Research Briefings', icon: BookOpen },
    { id: 'activity', label: 'Agent ID Activity', icon: Activity },
  ];

  return (
    <section aria-labelledby="admin-dashboard-heading" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-[#121933] via-[#0b152d] to-[#071124] p-5 shadow-xl shadow-slate-950/50 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            Server-Verified Admin · {session.address?.slice(0, 6)}…{session.address?.slice(-4)}
          </div>
          <h1
            id="admin-dashboard-heading"
            className="text-2xl font-extrabold tracking-tight text-white"
          >
            Crypto Forever Admin Dashboard
          </h1>
          <p className="text-xs text-slate-400">
            Manage posts, events &amp; news, research briefings, and on-chain Agent ID activity.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchAllAdminData()}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-700 bg-[#071024] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Data
        </button>
      </div>

      {/* Feedback banners */}
      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{loadError}</span>
        </div>
      )}
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{actionError}</span>
        </div>
      )}
      {actionMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{actionMessage}</span>
        </div>
      )}

      {/* Main layout: Sidebar + Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[230px_1fr]">
        {/* Sidebar Navigation */}
        <aside aria-label="Admin sections">
          <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-slate-800/90 bg-[#0b152d] p-2 lg:flex-col">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition sm:text-sm ${
                    isActive
                      ? 'bg-amber-400 text-slate-950 shadow-sm shadow-amber-400/20'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Active Panel */}
        <div className="min-w-0 space-y-5">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Metrics Grid */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Published Posts
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-emerald-300">
                    {loading ? '—' : overviewStats.publishedPosts}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Live on public website</p>
                </div>

                <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Draft Posts
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-amber-300">
                    {loading ? '—' : overviewStats.draftPosts}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Hidden from public users</p>
                </div>

                <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Events &amp; News
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-sky-300">
                    {loading ? '—' : overviewStats.eventsAndNews}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Total event &amp; news entries</p>
                </div>

                <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Research Briefings
                  </p>
                  <p className="mt-2 text-3xl font-extrabold text-purple-300">
                    {loading ? '—' : overviewStats.totalResearch}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {overviewStats.publishedResearch} published · {overviewStats.draftResearch} draft
                  </p>
                </div>
              </div>

              {/* Recent Updates */}
              <div className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                    Recent Content Updates
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPost(null);
                      setEditorOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Post
                  </button>
                </div>

                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
                  </div>
                ) : overviewStats.recentUpdates.length === 0 ? (
                  <p className="text-sm text-slate-400">No content entries yet.</p>
                ) : (
                  <div className="divide-y divide-slate-800/80">
                    {overviewStats.recentUpdates.map((item) => (
                      <div
                        key={item.key}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                              {item.kind}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                item.status === 'published'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : item.status === 'draft'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : 'bg-slate-700 text-slate-300'
                              }`}
                            >
                              {item.status}
                            </span>
                            <span className="truncate text-sm font-semibold text-white">
                              {item.title}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-slate-400">
                          <span>{item.updatedLabel}</span>
                          <button
                            type="button"
                            onClick={() => switchTab(item.targetTab)}
                            className="font-semibold text-amber-300 hover:underline"
                          >
                            Manage
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {(activeTab === 'posts' || activeTab === 'events-news') && (
            <div className="space-y-4 rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5">
              {/* Top Controls */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white">
                    {activeTab === 'events-news' ? 'Events & News Management' : 'All Posts'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {activeTab === 'events-news'
                      ? 'Create, edit, publish, or remove crypto events and news articles.'
                      : 'Create, edit, save drafts, publish/unpublish, and delete editorial posts.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingPost(null);
                    setEditorOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 self-start rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Plus className="h-4 w-4" />
                  {activeTab === 'events-news' ? 'Add Event / News' : 'Create Post'}
                </button>
              </div>

              {/* Search & Filters */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search title or summary…"
                    className="w-full rounded-xl border border-slate-700 bg-[#071024] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value as 'All' | PostCategory);
                    setPage(1);
                  }}
                  className="rounded-xl border border-slate-700 bg-[#071024] px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                >
                  <option value="All">All Categories</option>
                  <option value="Event">Event</option>
                  <option value="News">News</option>
                  {activeTab === 'posts' && <option value="Research">Research</option>}
                </select>

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'all' | PostStatus);
                    setPage(1);
                  }}
                  className="rounded-xl border border-slate-700 bg-[#071024] px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>

              {/* Table */}
              {loading ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-amber-300" />
                </div>
              ) : paginatedPosts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-sm text-slate-400">
                  No matching entries found.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="py-2.5 pr-3">Title</th>
                        <th className="py-2.5 pr-3">Category</th>
                        <th className="py-2.5 pr-3">Status</th>
                        <th className="py-2.5 pr-3">Updated</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {paginatedPosts.map((post) => {
                        const isBusy = busyId === post.id;
                        const isConfirming = confirmDeleteId === post.id;
                        return (
                          <tr key={post.id} className="hover:bg-slate-900/40">
                            <td className="max-w-xs py-3 pr-3">
                              <p className="truncate font-semibold text-white">{post.title}</p>
                              {post.summary && (
                                <p className="mt-0.5 truncate text-[11px] text-slate-400">
                                  {post.summary}
                                </p>
                              )}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-3">
                              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                                {post.category}
                              </span>
                            </td>
                            <td className="whitespace-nowrap py-3 pr-3">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                  post.status === 'published'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {post.status}
                              </span>
                            </td>
                            <td className="whitespace-nowrap py-3 pr-3 text-slate-400">
                              {formatDateTime(post.updatedAt)}
                            </td>
                            <td className="whitespace-nowrap py-3 text-right">
                              {isConfirming ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="text-[11px] text-rose-300">Confirm delete?</span>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleDeletePost(post)}
                                    className="rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-400 disabled:opacity-50"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-lg border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setEditingPost(post);
                                      setEditorOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-slate-500 hover:text-white disabled:opacity-50"
                                  >
                                    <Edit3 className="h-3 w-3" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleTogglePublish(post)}
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 ${
                                      post.status === 'published'
                                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                                        : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                                    }`}
                                  >
                                    {post.status === 'published' ? (
                                      <>
                                        <EyeOff className="h-3 w-3" /> Unpublish
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="h-3 w-3" /> Publish
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setConfirmDeleteId(post.id)}
                                    aria-label={`Delete ${post.title}`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination */}
              {filteredPosts.length > PAGE_SIZE && (
                <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400">
                  <span>
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safePage * PAGE_SIZE, filteredPosts.length)} of {filteredPosts.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-slate-200 hover:border-slate-500 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Prev
                    </button>
                    <span className="px-2">
                      Page {safePage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-slate-200 hover:border-slate-500 disabled:opacity-40"
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'research' && (
            <AdminResearchEditor
              onChanged={() => {
                void fetchAllAdminData();
                onContentChanged?.();
              }}
            />
          )}

          {activeTab === 'activity' && <AdminActivityDashboard />}
        </div>
      </div>

      {editorOpen && (
        <PostEditorModal
          initialPost={editingPost}
          onSave={(values) => {
            void handleSavePost(values);
          }}
          onClose={() => {
            setEditorOpen(false);
            setEditingPost(null);
          }}
        />
      )}
    </section>
  );
}
