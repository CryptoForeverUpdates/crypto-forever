/**
 * useApiPosts — fetches Events & News posts from the backend API.
 *
 * Endpoint selection by role:
 *   - 'admin'   → GET /api/admin/posts   (all statuses; requires server-side admin session)
 *   - 'premium' → GET /api/posts/member  (published only; requires Agent ID session)
 *   - 'visitor' → GET /api/posts         (published only; unauthenticated)
 *
 * Security:
 *   - Role is derived from the server-side session (useSession), never from localStorage.
 *   - Each endpoint is independently enforced by backend middleware.
 *   - On any error the hook returns an empty posts array and an error message.
 *   - When sessionAddress is null/undefined the hook makes NO network requests and
 *     returns an idle state — prevents demo-mode callers from touching backend APIs.
 *
 * Usage: only mount this hook when session.address is set (wallet authenticated).
 */

import { useCallback, useEffect, useReducer } from 'react';
import type { DemoRole, EditorialPost } from '../types/eventsNews';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export interface ApiPostsState {
  posts: EditorialPost[];
  loading: boolean;
  error: string | null;
}

export interface UseApiPostsReturn extends ApiPostsState {
  refresh: () => void;
  createPost: (values: ApiPostPayload) => Promise<void>;
  updatePost: (id: string, values: Partial<ApiPostPayload>) => Promise<void>;
  togglePublish: (id: string) => Promise<void>;
  deletePost: (id: string) => Promise<void>;
}

/** Wire shape of a post as returned by the backend (snake_case). */
interface ApiPost {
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

/** Shape for creating / updating a post. */
export interface ApiPostPayload {
  title: string;
  category: 'Event' | 'News' | 'Research';
  summary: string;
  content: string;
  image_url?: string | null;
  external_url?: string | null;
  external_link_label?: string | null;
  event_date?: string | null;
  status: 'draft' | 'published';
}

/** Map backend snake_case fields to frontend camelCase EditorialPost. */
function mapPost(p: ApiPost): EditorialPost {
  return {
    id: p.id,
    title: p.title,
    category: p.category as EditorialPost['category'],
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

function endpointForRole(role: DemoRole): string {
  if (role === 'admin') return `${API_BASE}/api/admin/posts`;
  if (role === 'premium') return `${API_BASE}/api/posts/member`;
  return `${API_BASE}/api/posts`;
}

type FetchAction =
  | { type: 'refresh' }
  | { type: 'success'; posts: EditorialPost[] }
  | { type: 'error'; message: string };

interface FetchState {
  posts: EditorialPost[];
  loading: boolean;
  error: string | null;
  tick: number;
}

function fetchReducer(state: FetchState, action: FetchAction): FetchState {
  switch (action.type) {
    case 'refresh':
      return { ...state, loading: true, error: null, tick: state.tick + 1 };
    case 'success':
      return { posts: action.posts, loading: false, error: null, tick: state.tick };
    case 'error':
      return { posts: [], loading: false, error: action.message, tick: state.tick };
  }
}

export function useApiPosts(role: DemoRole, sessionAddress: string | undefined): UseApiPostsReturn {
  const [state, dispatch] = useReducer(fetchReducer, {
    posts: [],
    loading: false,
    error: null,
    tick: 0,
  });

  const refresh = useCallback(() => dispatch({ type: 'refresh' }), []);

  useEffect(() => {
    // Guard: do NOT make any backend request when no wallet session is active.
    // This ensures demo-mode localStorage path never touches the real API.
    if (!sessionAddress) return;

    let cancelled = false;
    const controller = new AbortController();

    fetch(endpointForRole(role), { credentials: 'include', signal: controller.signal })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          const message =
            res.status === 401
              ? 'Session expired. Please sign in again.'
              : res.status === 403
                ? 'Access denied. Agent ID membership required.'
                : (body.error ?? `Server error (${res.status}).`);
          dispatch({ type: 'error', message });
          return;
        }
        const data = (await res.json()) as { posts: ApiPost[] };
        dispatch({ type: 'success', posts: data.posts.map(mapPost) });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof Error && err.name === 'AbortError') return;
        dispatch({ type: 'error', message: 'Could not reach server. Check your connection.' });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [state.tick, role, sessionAddress]);

  const createPost = useCallback(async (values: ApiPostPayload) => {
    const res = await fetch(`${API_BASE}/api/admin/posts`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? 'Failed to create post.');
    }
    refresh();
  }, [refresh]);

  const updatePost = useCallback(async (id: string, values: Partial<ApiPostPayload>) => {
    const res = await fetch(`${API_BASE}/api/admin/posts/${id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? 'Failed to update post.');
    }
    refresh();
  }, [refresh]);

  const togglePublish = useCallback(async (id: string) => {
    const res = await fetch(`${API_BASE}/api/admin/posts/${id}/toggle-publish`, {
      method: 'PATCH',
      credentials: 'include',
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? 'Failed to toggle publish status.');
    }
    refresh();
  }, [refresh]);

  const deletePost = useCallback(async (id: string) => {
    const res = await fetch(`${API_BASE}/api/admin/posts/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok && res.status !== 204) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error ?? 'Failed to delete post.');
    }
    refresh();
  }, [refresh]);

  return { ...state, refresh, createPost, updatePost, togglePublish, deletePost };
}
