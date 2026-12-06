import { useEffect, useState } from 'react';
import { EventsNewsSection } from './components/EventsNewsSection';
import { Footer } from './components/Footer';
import { MarketSection } from './components/MarketSection';
import { Navbar } from './components/Navbar';
import { AboutSection } from './components/AboutSection';
import { AdminDashboard } from './components/AdminDashboard';
import { WalletConnect } from './components/WalletConnect';
import { useSession } from './hooks/useSession';
import { useApiPosts } from './hooks/useApiPosts';
import { useWatchlist } from './hooks/useWatchlist';
import { useSiteSettings } from './hooks/useSiteSettings';
import type {
  AppSection,
  PostFormValues,
} from './types/eventsNews';
import type { ApiPostPayload } from './hooks/useApiPosts';

function sectionFromPath(pathname: string): AppSection {
  if (pathname === '/admin') return 'admin';
  if (pathname === '/about') return 'about';
  if (pathname === '/events-news') return 'events-news';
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
        section === 'admin'
          ? '/admin'
          : section === 'about'
            ? '/about'
            : section === 'events-news'
              ? '/events-news'
              : '/';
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

  // Clear any stale demo localStorage keys on mount
  useEffect(() => {
    try {
      window.localStorage.removeItem('crypto_forever_demo_role_v1');
      window.localStorage.removeItem('crypto_forever_posts_v1');
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const [apiWriteError, setApiWriteError] = useState<string | null>(null);

  // Live wallet session from the backend (SIWE authentication)
  const session = useSession();
  const siteSettings = useSiteSettings();

  // ── Personal Watchlist ───────────────────────────────────────────────────
  // Scoped to the authenticated session address.
  //   - Makes NO backend calls when session.address is null.
  //   - Resets to empty immediately on logout, disconnect, or account switch.
  //   - Owner is derived exclusively from the backend session cookie — never
  //     from a client-supplied address.
  const watchlist = useWatchlist(session.address ?? undefined);

  /**
   * Determine effective role for the Events & News section:
   *
   * Derived strictly from the signed server-side session cookie after
   * SIWE + read-only BNB Chain Agent ID verification.
   * No frontend-only state can grant member or admin access.
   *
   * - Authenticated + isAdmin   → 'admin'  (all posts + editorial CRUD)
   * - Authenticated + agentId   → 'member' (verified Agent ID member view)
   * - Otherwise                 → 'visitor' (public published posts)
   */
  const effectiveRole = (() => {
    if (!session.loading && session.address) {
      if (session.isAdmin) return 'admin' as const;
      if (session.agentIdHandle) return 'member' as const;
      return 'visitor' as const;
    }
    return 'visitor' as const;
  })();

  // ── Live API posts ────────────────────────────────────────────────────────
  const apiPosts = useApiPosts(effectiveRole, session.loading);

  const handleResetPosts = () => {
    // No-op in auth-only mode — demo reset is not applicable
  };

  /**
   * Admin write operations — authenticated path only.
   * The effectiveRole guard prevents non-admins from reaching these.
   */
  const handleCreatePost = async (values: PostFormValues) => {
    if (effectiveRole !== 'admin') return;
    if (!session.address) return;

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
  };

  const handleUpdatePost = async (id: string, values: PostFormValues) => {
    if (effectiveRole !== 'admin') return;
    if (!session.address) return;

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
  };

  const handleTogglePublish = async (id: string) => {
    if (effectiveRole !== 'admin') return;
    if (!session.address) return;

    try {
      setApiWriteError(null);
      await apiPosts.togglePublish(id);
    } catch (err) {
      setApiWriteError(err instanceof Error ? err.message : 'Failed to toggle publish status.');
    }
  };

  const handleDeletePost = async (id: string) => {
    if (effectiveRole !== 'admin') return;
    if (!session.address) return;

    try {
      setApiWriteError(null);
      await apiPosts.deletePost(id);
    } catch (err) {
      setApiWriteError(err instanceof Error ? err.message : 'Failed to delete post.');
    }
  };

  const activePosts = apiPosts.posts;
  const activeStorageError = apiWriteError;
  const activeApiError = apiPosts.error;
  const activeApiLoading = apiPosts.loading;

  return (
    <div className="flex min-h-screen flex-col text-slate-100">
      <Navbar
        activeSection={activeSection}
        onSelectSection={navigateSection}
        session={session}
        onAuthChange={session.refresh}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {activeSection === 'market' ? (
          <MarketSection
            sessionAddress={session.address ?? undefined}
            watchlist={watchlist}
            onOpenEventsNews={() => navigateSection('events-news')}
            siteSettings={siteSettings.settings}
          />
        ) : activeSection === 'about' ? (
          <AboutSection />
        ) : activeSection === 'admin' ? (
          session.loading ? (
            <div className="flex items-center justify-center py-28">
              <span className="h-7 w-7 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
            </div>
          ) : session.address && session.isAdmin ? (
            <AdminDashboard
              session={session}
              onContentChanged={apiPosts.refresh}
              onSettingsChanged={siteSettings.refresh}
            />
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
        ) : session.loading ? (
          /* Show a neutral loading placeholder while the session fetch is in flight. */
          <div className="flex items-center justify-center py-28">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
          </div>
        ) : (
          <EventsNewsSection
            effectiveRole={effectiveRole}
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
        )}
      </main>

      <Footer onOpenAbout={() => navigateSection('about')} />
    </div>
  );
}

export default App;
