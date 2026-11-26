import { SEED_POSTS } from '../data/seedPosts';
import type {
  DemoRole,
  EditorialPost,
  PostCategory,
  PostFormValues,
  PostStatus,
} from '../types/eventsNews';
import { sanitizeExternalUrl, sanitizeImageUrl } from '../utils/urlSafety';

const POSTS_STORAGE_KEY = 'crypto_forever_posts_v1';
const ROLE_STORAGE_KEY = 'crypto_forever_demo_role_v1';

export interface SaveResult {
  ok: boolean;
  error?: string;
}

function isPostCategory(value: unknown): value is PostCategory {
  return value === 'Event' || value === 'News' || value === 'Research';
}

function isPostStatus(value: unknown): value is PostStatus {
  return value === 'draft' || value === 'published';
}

function normalizeStoredPost(raw: unknown): EditorialPost | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;

  if (
    typeof item.id !== 'string' ||
    !item.id.trim() ||
    typeof item.title !== 'string' ||
    !item.title.trim() ||
    typeof item.summary !== 'string' ||
    typeof item.content !== 'string'
  ) {
    return null;
  }

  const now = new Date().toISOString();
  const status: PostStatus = isPostStatus(item.status) ? item.status : 'draft';
  const createdAt =
    typeof item.createdAt === 'string' && item.createdAt ? item.createdAt : now;
  const updatedAt =
    typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : createdAt;

  return {
    id: item.id,
    title: item.title.trim(),
    category: isPostCategory(item.category) ? item.category : 'News',
    summary: item.summary.trim(),
    content: item.content.trim(),
    imageUrl: typeof item.imageUrl === 'string' ? sanitizeImageUrl(item.imageUrl) : '',
    externalUrl:
      typeof item.externalUrl === 'string' ? sanitizeExternalUrl(item.externalUrl) : '',
    externalLinkLabel:
      typeof item.externalLinkLabel === 'string' && item.externalLinkLabel.trim()
        ? item.externalLinkLabel.trim()
        : 'Open External Resource',
    eventDate: typeof item.eventDate === 'string' ? item.eventDate.trim() : '',
    status,
    createdAt,
    updatedAt,
    publishedAt:
      status === 'published'
        ? typeof item.publishedAt === 'string' && item.publishedAt
          ? item.publishedAt
          : updatedAt
        : null,
  };
}

export function loadStoredRole(): DemoRole {
  try {
    const saved = window.localStorage.getItem(ROLE_STORAGE_KEY);
    if (saved === 'visitor' || saved === 'premium' || saved === 'admin') {
      return saved;
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return 'visitor';
}

export function saveStoredRole(role: DemoRole): void {
  try {
    window.localStorage.setItem(ROLE_STORAGE_KEY, role);
  } catch {
    // Ignore storage write errors
  }
}

export function loadStoredPosts(): EditorialPost[] {
  try {
    const raw = window.localStorage.getItem(POSTS_STORAGE_KEY);
    if (!raw) {
      return SEED_POSTS;
    }
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const normalized = parsed
        .map(normalizeStoredPost)
        .filter((post): post is EditorialPost => post !== null);
      return normalized.length > 0 || parsed.length === 0 ? normalized : SEED_POSTS;
    }
  } catch {
    // Fallback to initial seeded posts
  }
  return SEED_POSTS;
}

export function saveStoredPosts(posts: EditorialPost[]): SaveResult {
  try {
    window.localStorage.setItem(POSTS_STORAGE_KEY, JSON.stringify(posts));
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'QuotaExceededError'
        ? 'Browser storage quota exceeded. Remove or use a smaller image before saving more posts.'
        : 'Unable to persist posts to browser storage.';
    return { ok: false, error: message };
  }
}

export function resetStoredPosts(): { posts: EditorialPost[]; saveResult: SaveResult } {
  const saveResult = saveStoredPosts(SEED_POSTS);
  return { posts: SEED_POSTS, saveResult };
}

export function createEditorialPost(values: PostFormValues): EditorialPost {
  const now = new Date().toISOString();
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `post-${crypto.randomUUID()}`
      : `post-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    title: values.title.trim(),
    category: values.category,
    summary: values.summary.trim(),
    content: values.content.trim(),
    imageUrl: sanitizeImageUrl(values.imageUrl),
    externalUrl: sanitizeExternalUrl(values.externalUrl),
    externalLinkLabel: values.externalLinkLabel.trim() || 'Open External Resource',
    eventDate: values.eventDate.trim(),
    status: values.status,
    createdAt: now,
    updatedAt: now,
    publishedAt: values.status === 'published' ? now : null,
  };
}

export function updateEditorialPost(
  existing: EditorialPost,
  values: PostFormValues,
): EditorialPost {
  const now = new Date().toISOString();
  const publishedAt =
    values.status === 'published'
      ? existing.publishedAt ?? now
      : null;

  return {
    ...existing,
    title: values.title.trim(),
    category: values.category,
    summary: values.summary.trim(),
    content: values.content.trim(),
    imageUrl: sanitizeImageUrl(values.imageUrl),
    externalUrl: sanitizeExternalUrl(values.externalUrl),
    externalLinkLabel: values.externalLinkLabel.trim() || 'Open External Resource',
    eventDate: values.eventDate.trim(),
    status: values.status,
    updatedAt: now,
    publishedAt,
  };
}
