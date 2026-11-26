import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Edit3,
  ExternalLink,
  Eye,
  Newspaper,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DemoRole,
  EditorialPost,
  PostCategory,
  PostFormValues,
  PostStatus,
} from '../types/eventsNews';
import { formatDateTime, formatEventDate } from '../utils/formatters';
import { sanitizeExternalUrl } from '../utils/urlSafety';
import { PostDetailModal } from './PostDetailModal';
import { PostEditorModal } from './PostEditorModal';
import { PremiumDemoGate } from './PremiumDemoGate';
import { SafePostImage } from './SafePostImage';

interface EventsNewsSectionProps {
  demoRole: DemoRole;
  /** True when rendering with a live wallet session (backend data). */
  isLiveMode: boolean;
  onChangeRole: (role: DemoRole) => void;
  posts: EditorialPost[];
  /** True while the initial API fetch is in-flight (live mode only). */
  apiLoading: boolean;
  /** Error from the backend posts fetch, if any (live mode only). */
  apiError: string | null;
  /** Re-fetch posts from the backend (live mode only). */
  onRefreshApi: () => void;
  storageError: string | null;
  onDismissStorageError: () => void;
  onCreatePost: (values: PostFormValues) => void;
  onUpdatePost: (id: string, values: PostFormValues) => void;
  onTogglePublish: (id: string) => void;
  onDeletePost: (id: string) => void;
  onResetPosts: () => void;
}

type CategoryFilter = 'All' | PostCategory;
type AdminStatusFilter = 'all' | PostStatus;

export function EventsNewsSection({
  demoRole,
  isLiveMode,
  onChangeRole,
  posts,
  apiLoading,
  apiError,
  onRefreshApi,
  storageError,
  onDismissStorageError,
  onCreatePost,
  onUpdatePost,
  onTogglePublish,
  onDeletePost,
  onResetPosts,
}: EventsNewsSectionProps) {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [statusFilter, setStatusFilter] = useState<AdminStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [readingPostId, setReadingPostId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<EditorialPost | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isAdmin = demoRole === 'admin';

  // Enforce strict role visibility before any filtering or modal lookup.
  const roleAllowedPosts = useMemo(() => {
    if (demoRole === 'visitor') {
      return [];
    }
    return isAdmin ? posts : posts.filter((post) => post.status === 'published');
  }, [demoRole, isAdmin, posts]);

  const visiblePosts = useMemo(() => {
    if (demoRole === 'visitor') {
      return [];
    }

    const normalizedSearch = searchQuery.trim().toLowerCase();

    return roleAllowedPosts
      .filter((post) => {
        if (categoryFilter !== 'All' && post.category !== categoryFilter) {
          return false;
        }
        if (isAdmin && statusFilter !== 'all' && post.status !== statusFilter) {
          return false;
        }
        if (normalizedSearch) {
          return (
            post.title.toLowerCase().includes(normalizedSearch) ||
            post.summary.toLowerCase().includes(normalizedSearch) ||
            post.category.toLowerCase().includes(normalizedSearch)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const dateA = new Date(a.publishedAt ?? a.updatedAt).getTime();
        const dateB = new Date(b.publishedAt ?? b.updatedAt).getTime();
        return dateB - dateA;
      });
  }, [demoRole, isAdmin, roleAllowedPosts, categoryFilter, statusFilter, searchQuery]);

  // Derived from roleAllowedPosts so switching Admin -> Premium immediately hides any open Draft.
  const activeReadingPost = useMemo(() => {
    if (!readingPostId) return null;
    return roleAllowedPosts.find((post) => post.id === readingPostId) ?? null;
  }, [readingPostId, roleAllowedPosts]);

  // ── API loading state (live mode only) ───────────────────────────────────
  if (apiLoading && demoRole !== 'visitor') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-28">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
        <p className="text-sm text-slate-400">Loading briefings…</p>
      </div>
    );
  }

  // ── API fetch error state (live mode only) ───────────────────────────────
  if (apiError && demoRole !== 'visitor') {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <AlertTriangle className="h-10 w-10 text-amber-400" />
        <div className="text-center">
          <h2 className="text-base font-bold text-white">Could not load briefings</h2>
          <p className="mt-1 text-sm text-slate-400">{apiError}</p>
        </div>
        <button
          type="button"
          onClick={onRefreshApi}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/10 px-4 py-2 text-sm font-bold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
        >
          Retry
        </button>
      </div>
    );
  }

  // Strict non-premium visitor isolation: zero posts, headlines, previews, or images are rendered.
  if (demoRole === 'visitor') {
    return (
      <PremiumDemoGate
        onActivatePremium={() => onChangeRole('premium')}
        onActivateAdmin={() => onChangeRole('admin')}
      />
    );
  }

  const publishedCount = posts.filter((p) => p.status === 'published').length;
  const draftCount = posts.filter((p) => p.status === 'draft').length;

  const openCreateModal = () => {
    setEditingPost(null);
    setEditorOpen(true);
  };

  const openEditModal = (post: EditorialPost) => {
    setEditingPost(post);
    setEditorOpen(true);
  };

  const handleSaveEditor = (values: PostFormValues) => {
    if (editingPost) {
      onUpdatePost(editingPost.id, values);
    } else {
      onCreatePost(values);
    }
    setEditorOpen(false);
    setEditingPost(null);
  };

  return (
    <section aria-labelledby="events-news-heading" className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0b1630] via-[#0a142a] to-[#071124] p-6 shadow-xl shadow-slate-950/50 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                {isLiveMode ? 'Admin · Full Editorial Control' : 'Admin Demo Studio · Full Editorial Control'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                {isLiveMode ? 'Premium Member · Agent ID Verified' : 'Premium Demo Member · Read-Only Access'}
              </span>
            )}
            <span className="rounded-full border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-300">
              No public submissions · No comments
            </span>
          </div>

          <h1
            id="events-news-heading"
            className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
          >
            Events &amp; News
          </h1>
          <p className="max-w-2xl text-sm text-slate-400">
            {isAdmin
              ? 'Create, edit, publish, or delete briefings with custom cover imagery and verified external resources.'
              : isLiveMode
                ? 'Exclusive crypto events, institutional news briefings, and research notes curated for verified Agent ID members.'
                : 'Exclusive published crypto events, institutional news briefings, and research notes curated for Premium Demo members.'}
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2.5">
            {!isLiveMode && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  onResetPosts();
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#071024] px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-slate-600 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Posts
              </button>
            )}
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" />
              Create Post
            </button>
          </div>
        )}
      </div>

      {/* Storage Quota Warning (Admin) */}
      {isAdmin && storageError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{storageError}</span>
          </div>
          <button
            type="button"
            onClick={onDismissStorageError}
            aria-label="Dismiss storage warning"
            className="rounded-lg p-1 text-amber-200/80 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filters & Search Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/90 bg-[#0b152d] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Event', 'News', 'Research'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                categoryFilter === cat
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-slate-800 bg-[#071024] text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}

          {isAdmin && (
            <div className="ml-0 flex items-center gap-1.5 border-slate-800 pl-0 sm:ml-2 sm:border-l sm:pl-3">
              {(
                [
                  { id: 'all', label: `All (${posts.length})` },
                  { id: 'published', label: `Published (${publishedCount})` },
                  { id: 'draft', label: `Drafts (${draftCount})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    statusFilter === item.id
                      ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter briefings..."
            aria-label="Filter Events and News briefings"
            className="w-full rounded-xl border border-slate-700/80 bg-[#071024] py-2 pl-10 pr-9 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear briefings filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Posts Grid */}
      {visiblePosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0b152d]/60 p-12 text-center">
          <Newspaper className="mx-auto h-10 w-10 text-slate-600" />
          <h2 className="mt-3 text-base font-bold text-white">
            No briefings match your current view
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {isAdmin
              ? 'Create a new post or adjust the status and category filters above.'
              : 'No published briefings match this filter yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {visiblePosts.map((post) => {
            const safeExternalUrl = sanitizeExternalUrl(post.externalUrl);
            const isDraft = post.status === 'draft';

            return (
              <article
                key={post.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0b152d] shadow-lg shadow-slate-950/40 transition hover:border-emerald-500/40"
              >
                <SafePostImage
                  src={post.imageUrl}
                  alt={post.title}
                  containerClassName="relative h-44 w-full overflow-hidden border-b border-slate-800 bg-[#071024]"
                  fallbackClassName="flex h-24 items-center justify-center border-b border-slate-800 bg-gradient-to-r from-[#081229] to-[#0f2247]"
                />

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                      {post.category}
                    </span>

                    {isAdmin && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isDraft
                            ? 'border border-amber-400/40 bg-amber-400/15 text-amber-200'
                            : 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {isDraft ? 'Draft' : 'Published'}
                      </span>
                    )}
                  </div>

                  <h2 className="mt-3 text-lg font-bold leading-snug text-white">
                    {post.title}
                  </h2>

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    {post.eventDate && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                        {formatEventDate(post.eventDate)}
                      </span>
                    )}
                    <span>
                      {post.publishedAt
                        ? formatDateTime(post.publishedAt)
                        : 'Unpublished'}
                    </span>
                  </div>

                  <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-300">
                    {post.summary}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-4">
                    <button
                      type="button"
                      onClick={() => setReadingPostId(post.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Read Briefing
                    </button>

                    {safeExternalUrl && (
                      <a
                        href={safeExternalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#071024] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-emerald-400/50 hover:text-emerald-300"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        External Link
                      </a>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/60 pt-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(post)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-400/50 hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => onTogglePublish(post.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                            isDraft
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              : 'border border-amber-400/40 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
                          }`}
                        >
                          <Send className="h-3.5 w-3.5" />
                          {isDraft ? 'Publish' : 'Unpublish'}
                        </button>
                      </div>

                      {confirmDeleteId === post.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeletePost(post.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-700 px-2 py-1.5 text-xs text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(post.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <PostDetailModal
        post={activeReadingPost}
        onClose={() => setReadingPostId(null)}
      />

      {isAdmin && editorOpen && (
        <PostEditorModal
          initialPost={editingPost}
          onSave={handleSaveEditor}
          onClose={() => {
            setEditorOpen(false);
            setEditingPost(null);
          }}
        />
      )}
    </section>
  );
}
