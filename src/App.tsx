import { useEffect, useState } from 'react';
import { EventsNewsSection } from './components/EventsNewsSection';
import { Footer } from './components/Footer';
import { MarketSection } from './components/MarketSection';
import { Navbar } from './components/Navbar';
import { AgentIdGate } from './components/AgentIdGate';
import { ResearchSection } from './components/ResearchSection';
import { TransparencySection } from './components/TransparencySection';
import { AdminActivityDashboard } from './components/AdminActivityDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { PremiumPage } from './components/PremiumPage';
import { WalletConnect } from './components/WalletConnect';
import { useSession } from './hooks/useSession';
import { useApiPosts } from './hooks/useApiPosts';
import { useWatchlist } from './hooks/useWatchlist';
import {
  loadStoredPosts,
  loadStoredRole,
  resetStoredPosts,
  saveStoredPosts,
  saveStoredRole,
  createEditorialPost,
  updateEditorialPost,
} from './services/postsStore';
import type {
  AppSection,
  DemoRole,
  EditorialPost,
  PostFormValues,
} from './types/eventsNews';
import type { ApiPostPayload } from './hooks/useApiPosts';

function sectionFromPath(pathname: string): AppSection {
  if (pathname === '/premium') return 'premium';
  if (pathname === '/admin') return 'admin';
  return 'market';
}

export function App() {
  const [activeSection, setActiveSection] = useState<AppSection>(() =>
    typeof window !== 'undefined' ? sectionFromPath(window.location.pathname) : 'market',
  );

  const navigateSection = (section: AppSection) => {
    setActiveSection(section);
    if (typeof window !== 'undefined') {
      const targetPath =
        section === 'premium' ? '/premium' : section === 'admin' ? '/admin' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setActiveSection(sectionFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [demoRole, setDemoRole] = useState<DemoRole>(() => loadStoredRole());
  const [posts, setPosts] = useState<EditorialPost[]>(() => loadStoredPosts());
  const [storageError, setStorageError] = useState<string | null>(null);
  const [apiWriteError, setApiWriteError] = useState<string | null>(null);

  // Live wallet session from the backend (SIWE authentication)
  const session = useSession();

  // ── Personal Watchlist ───────────────────────────────────────────────────
  // Scoped to the authenticated session address.
  //   - Makes NO backend calls when session.address is null (demo/visitor).
  //   - Resets to empty immediately on logout, disconnect, or account switch.
  //   - Owner is derived exclusively from the backend session cookie — never
  //     from a client-supplied address.
  const watchlist = useWatchlist(session.address ?? undefined);

  /**
   * Determine effective role for the Events & News section:
   *
   * When the user is authenticated with an Agent ID via their real wallet,
   * the demoRole switcher is bypassed and we use the real server session.
   *
   * - Authenticated + isAdmin   → show admin view
   * - Authenticated + agentId   → show premium member view
   * - Authenticated (no agentId)→ show visitor gate (AgentIdGate)
   * - Not authenticated          → fall back to demoRole switcher (unchanged)
   */
  const effectiveDemoRole: DemoRole = (() => {
    if (!session.loading && session.address) {
      if (session.isAdmin) return 'admin';
      if (session.agentIdHandle) return 'premium';
      // Authenticated but no Agent ID — force visitor so AgentIdGate renders
      return 'visitor';
    }
    return demoRole;
  })();

  // ── Live API posts (wallet mode) ─────────────────────────────────────────
  // Only active when wallet session is established; endpoint chosen by role.
  // Passing session.address ensures the hook makes no network calls in demo mode.
  const apiPosts = useApiPosts(effectiveDemoRole, session.address ?? undefined);

  // ── Demo / localStorage post operations (no-wallet path) ─────────────────

  const handleChangeRole = (nextRole: DemoRole) => {
    setDemoRole(nextRole);
    saveStoredRole(nextRole);
  };

  const persistPosts = (updater: (prev: EditorialPost[]) => EditorialPost[]) => {
    setPosts((prev) => {
      const next = updater(prev);
      const result = saveStoredPosts(next);
      setStorageError(result.ok ? null : (result.error ?? 'Unable to save posts.'));
      return next;
    });
  };

  /**
   * Admin write operations — two paths:
   *   1. Wallet authenticated → call real backend API, then apiPosts.refresh()
   *   2. Demo mode (no wallet) → update localStorage only
   *
   * The effectiveDemoRole guard prevents non-admins from reaching these.
   */
  const handleCreatePost = async (values: PostFormValues) => {
    if (effectiveDemoRole !== 'admin') return;

    if (session.address) {
      // Real mode: persist to backend
      const payload: ApiPostPayload = {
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
        setApiWriteError(null);
        await apiPosts.createPost(payload);
      } catch (err) {
        setApiWriteError(err instanceof Error ? err.message : 'Failed to create post.');
      }
    } else {
      // Demo mode: localStorage only
      const created = createEditorialPost(values);
      persistPosts((prev) => [created, ...prev]);
    }
  };

  const handleUpdatePost = async (id: string, values: PostFormValues) => {
    if (effectiveDemoRole !== 'admin') return;

    if (session.address) {
      const payload: Partial<ApiPostPayload> = {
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
        setApiWriteError(null);
        await apiPosts.updatePost(id, payload);
      } catch (err) {
        setApiWriteError(err instanceof Error ? err.message : 'Failed to update post.');
      }
    } else {
      persistPosts((prev) =>
        prev.map((post) =>
          post.id === id ? updateEditorialPost(post, values) : post,
        ),
      );
    }
  };

  const handleTogglePublish = async (id: string) => {
    if (effectiveDemoRole !== 'admin') return;

    if (session.address) {
      try {
        setApiWriteError(null);
        await apiPosts.togglePublish(id);
      } catch (err) {
        setApiWriteError(err instanceof Error ? err.message : 'Failed to toggle publish status.');
      }
    } else {
      const now = new Date().toISOString();
      persistPosts((prev) =>
        prev.map((post) => {
          if (post.id !== id) return post;
          const nextStatus = post.status === 'published' ? 'draft' : 'published';
          return {
            ...post,
            status: nextStatus,
            updatedAt: now,
            publishedAt: nextStatus === 'published' ? post.publishedAt ?? now : null,
          };
        }),
      );
    }
  };

  const handleDeletePost = async (id: string) => {
    if (effectiveDemoRole !== 'admin') return;

    if (session.address) {
      try {
        setApiWriteError(null);
        await apiPosts.deletePost(id);
      } catch (err) {
        setApiWriteError(err instanceof Error ? err.message : 'Failed to delete post.');
      }
    } else {
      persistPosts((prev) => prev.filter((post) => post.id !== id));
    }
  };

  const handleResetPosts = () => {
    if (effectiveDemoRole !== 'admin') return;
    // Reset is demo-only (re-seeds localStorage). In wallet mode, this no-ops.
    if (session.address) return;
    const { posts: reset, saveResult } = resetStoredPosts();
    setPosts(reset);
    setStorageError(saveResult.ok ? null : (saveResult.error ?? 'Unable to reset posts.'));
  };

  // Which post list to show:
  //   - Wallet connected → use live API data
  //   - Demo mode        → use localStorage posts
  const activePosts = session.address ? apiPosts.posts : posts;
  const activeStorageError = session.address ? apiWriteError : storageError;
  const activeApiError = session.address ? apiPosts.error : null;
  const activeApiLoading = session.address ? apiPosts.loading : false;

  return (
    <div className="flex min-h-screen flex-col text-slate-100">
      <Navbar
        activeSection={activeSection}
        onSelectSection={navigateSection}
        demoRole={demoRole}
        onChangeRole={handleChangeRole}
        session={session}
        onAuthChange={session.refresh}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {activeSection === 'market' ? (
          <MarketSection
            sessionAddress={session.address ?? undefined}
            watchlist={watchlist}
            onExploreResearch={() => navigateSection('research')}
            onExplorePremium={() => navigateSection('premium')}
          />
        ) : activeSection === 'premium' ? (
          <PremiumPage
            session={session}
            onAuthChange={session.refresh}
            onBackToMarket={() => navigateSection('market')}
            onOpenResearch={() => navigateSection('research')}
            onOpenEventsNews={() => navigateSection('events-news')}
          />
        ) : activeSection === 'transparency' ? (
          <TransparencySection />
        ) : activeSection === 'admin' ? (
          session.loading ? (
            <div className="flex items-center justify-center py-28">
              <span className="h-7 w-7 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
            </div>
          ) : session.address && session.isAdmin ? (
            <AdminDashboard session={session} onContentChanged={apiPosts.refresh} />
          ) : (
            <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-rose-500/40 bg-[#0b152d] p-6 text-center">
              <h1 className="text-lg font-bold text-white">Admin Access Required</h1>
              <p className="text-sm text-slate-300">
                {session.address
                  ? 'Your connected wallet is not in the backend ADMIN_ADDRESSES allowlist (HTTP 403).'
                  : 'Connect an authorized admin wallet and sign the SIWE message to access the Admin Dashboard.'}
              </p>
              <div className="flex justify-center pt-1">
                <WalletConnect session={session} onAuthChange={session.refresh} />
              </div>
            </div>
          )
        ) : activeSection === 'admin-activity' ? (
          session.address && session.isAdmin ? (
            <AdminActivityDashboard />
          ) : (
            <div className="mx-auto max-w-xl rounded-2xl border border-rose-500/40 bg-[#0b152d] p-6 text-center text-sm text-rose-200">
              Admin authentication is required to view Agent ID On-Chain Activity.
            </div>
          )
        ) : activeSection === 'research' ? (
          /* Research section — public index for all; full briefings require Agent ID.
             Backend enforces the Agent ID gate — session.agentIdHandle is from the
             server-verified session cookie, never from frontend state. */
          <ResearchSection session={session} />
        ) : session.loading ? (
          /* Show a neutral loading placeholder while the session fetch is in flight.
             This prevents briefly showing demo content to what may be an authenticated
             wallet session, then flipping to a different view on resolution. */
          <div className="flex items-center justify-center py-28">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
          </div>
        ) : session.address ? (
          /*
           * Real wallet session — AgentIdGate enforces on-chain Agent ID ownership.
           * demoRole switcher has NO effect on access when a wallet is connected.
           * Posts come from the real backend API, not localStorage.
           */
          <AgentIdGate session={session}>
            <EventsNewsSection
              demoRole={effectiveDemoRole}
              isLiveMode={true}
              onChangeRole={handleChangeRole}
              posts={activePosts}
              apiLoading={activeApiLoading}
              apiError={activeApiError}
              onRefreshApi={apiPosts.refresh}
              storageError={activeStorageError}
              onDismissStorageError={() => setApiWriteError(null)}
              onCreatePost={(v) => { void handleCreatePost(v); }}
              onUpdatePost={(id, v) => { void handleUpdatePost(id, v); }}
              onTogglePublish={(id) => { void handleTogglePublish(id); }}
              onDeletePost={(id) => { void handleDeletePost(id); }}
              onResetPosts={handleResetPosts}
            />
          </AgentIdGate>
        ) : (
          /* No wallet connected — demo switcher path (unchanged from original UX). */
          <EventsNewsSection
            demoRole={effectiveDemoRole}
            isLiveMode={false}
            onChangeRole={handleChangeRole}
            posts={activePosts}
            apiLoading={false}
            apiError={null}
            onRefreshApi={() => undefined}
            storageError={activeStorageError}
            onDismissStorageError={() => setStorageError(null)}
            onCreatePost={(v) => { void handleCreatePost(v); }}
            onUpdatePost={(id, v) => { void handleUpdatePost(id, v); }}
            onTogglePublish={(id) => { void handleTogglePublish(id); }}
            onDeletePost={(id) => { void handleDeletePost(id); }}
            onResetPosts={handleResetPosts}
          />
        )}
      </main>

      <Footer onOpenTransparency={() => navigateSection('transparency')} />
    </div>
  );
}

export default App;
