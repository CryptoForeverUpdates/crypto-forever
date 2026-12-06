/**
 * routes/posts.ts
 *
 * Events & News CRUD routes with strict access control.
 *
 * Access levels:
 *   - Visitor    → GET /api/posts (published only, full content)
 *   - Agent ID   → GET /api/posts/member (same as public, gated for future exclusives)
 *   - Admin only → POST/PATCH/DELETE /api/admin/posts
 *
 * SECURITY INVARIANT:
 *   Draft posts are NEVER sent to non-admin requests — not even field names.
 *   Image URLs from admin input are validated as safe HTTP/HTTPS URLs.
 *   External URLs are sanitised (no javascript:, data:, etc.).
 */
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAgentId } from '../middleware/requireAgentId.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

// ─── Types ───────────────────────────────────────────────────────────────────

interface PostRow {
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

// ─── URL Safety ───────────────────────────────────────────────────────────────

const SAFE_URL_RE = /^https?:\/\/.+/i;
const TELEGRAM_MEDIA_PATH_RE = /^\/api\/media\/telegram\/[A-Za-z0-9_-]{8,200}$/;

function sanitiseUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!SAFE_URL_RE.test(trimmed)) return null;
  return trimmed;
}

function sanitiseImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (TELEGRAM_MEDIA_PATH_RE.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}

// ─── Schemas ─────────────────────────────────────────────────────────────────

const CategorySchema = z.enum(['Event', 'News']);

/** Only allow safe http/https URLs — block javascript:, data:, etc. */
const SafeUrlSchema = z
  .string()
  .url()
  .refine((v) => /^https?:\/\//i.test(v), { message: 'URL must use http or https scheme.' })
  .nullable()
  .optional();

/** Allow http/https URLs OR the internal Telegram media proxy path (/api/media/telegram/:fileId). */
const SafeImageUrlSchema = z
  .string()
  .refine((v) => sanitiseImageUrl(v) !== null, {
    message: 'Image URL must use http/https or match /api/media/telegram/<fileId>.',
  })
  .nullable()
  .optional();

const CreatePostSchema = z.object({
  title: z.string().min(1).max(200),
  category: CategorySchema,
  summary: z.string().max(500).default(''),
  content: z.string().default(''),
  image_url: SafeImageUrlSchema,
  external_url: SafeUrlSchema,
  external_link_label: z.string().max(80).nullable().optional(),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  status: z.enum(['draft', 'published']).default('draft'),
});

const UpdatePostSchema = CreatePostSchema.partial();

const PostIdParamSchema = z.object({ id: z.string().min(1) });

// ─── Route Plugin ─────────────────────────────────────────────────────────────

export async function postsRoutes(app: FastifyInstance): Promise<void> {
  /**
   * GET /api/posts
   * Public. Returns ALL published posts (complete content).
   * Draft posts are never included, never partially leaked.
   */
  app.get('/api/posts', async (_request: FastifyRequest, reply: FastifyReply) => {
    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM posts WHERE status = 'published' ORDER BY published_at DESC`)
      .all() as unknown as PostRow[];

    return reply.send({ posts: rows });
  });

  /**
   * GET /api/posts/member
   * Requires Agent ID. Currently returns same published posts as public endpoint.
   * This gate exists so future exclusive content can be added without breaking the contract.
   */
  app.get(
    '/api/posts/member',
    { preHandler: [requireAuth, requireAgentId] },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      const db = getDb();
      const rows = db
        .prepare(`SELECT * FROM posts WHERE status = 'published' ORDER BY published_at DESC`)
        .all() as unknown as PostRow[];

      return reply.send({ posts: rows });
    },
  );

  // ─── Admin Routes ────────────────────────────────────────────────────────

  /**
   * GET /api/admin/posts
   * Admin only. Returns ALL posts (draft and published).
   */
  app.get(
    '/api/admin/posts',
    { preHandler: [requireAuth, requireAdmin] },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      const db = getDb();
      const rows = db
        .prepare(`SELECT * FROM posts WHERE status != 'deleted' ORDER BY created_at DESC`)
        .all() as unknown as PostRow[];

      return reply.send({ posts: rows });
    },
  );

  /**
   * POST /api/admin/posts
   * Admin only. Creates a new post.
   */
  app.post(
    '/api/admin/posts',
    { preHandler: [requireAuth, requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parseResult = CreatePostSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.code(400).send({ error: 'Validation failed.', details: parseResult.error.flatten() });
      }

      const data = parseResult.data;
      const db = getDb();
      const id = `post-${randomBytes(8).toString('hex')}`;
      const now = new Date().toISOString();
      const publishedAt = data.status === 'published' ? now : null;

      db.prepare(`
        INSERT INTO posts (id, title, category, summary, content, image_url, external_url,
                           external_link_label, event_date, status, created_at, updated_at, published_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, data.title, data.category, data.summary ?? '', data.content ?? '',
        sanitiseImageUrl(data.image_url), sanitiseUrl(data.external_url),
        data.external_link_label ?? null, data.event_date ?? null,
        data.status, now, now, publishedAt,
      );

      const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as unknown as PostRow;
      return reply.code(201).send({ post: row });
    },
  );

  /**
   * PATCH /api/admin/posts/:id
   * Admin only. Partially updates a post.
   */
  app.patch(
    '/api/admin/posts/:id',
    { preHandler: [requireAuth, requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const paramResult = PostIdParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        return reply.code(400).send({ error: 'Invalid post ID.' });
      }

      const parseResult = UpdatePostSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.code(400).send({ error: 'Validation failed.', details: parseResult.error.flatten() });
      }

      const { id } = paramResult.data;
      const data = parseResult.data;
      const db = getDb();

      const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as unknown as PostRow | undefined;
      if (!existing) {
        return reply.code(404).send({ error: 'Post not found.' });
      }

      const now = new Date().toISOString();
      const wasPublished = existing.status === 'published';
      const becomesPublished = data.status === 'published' && !wasPublished;
      const publishedAt = becomesPublished ? now : existing.published_at;

      db.prepare(`
        UPDATE posts SET
          title               = ?,
          category            = ?,
          summary             = ?,
          content             = ?,
          image_url           = ?,
          external_url        = ?,
          external_link_label = ?,
          event_date          = ?,
          status              = ?,
          updated_at          = ?,
          published_at        = ?
        WHERE id = ?
      `).run(
        data.title ?? existing.title,
        data.category ?? existing.category,
        data.summary ?? existing.summary,
        data.content ?? existing.content,
        sanitiseImageUrl(data.image_url !== undefined ? data.image_url : existing.image_url),
        sanitiseUrl(data.external_url !== undefined ? data.external_url : existing.external_url),
        data.external_link_label !== undefined ? (data.external_link_label ?? null) : existing.external_link_label,
        data.event_date !== undefined ? (data.event_date ?? null) : existing.event_date,
        data.status ?? existing.status,
        now,
        publishedAt,
        id,
      );

      const updated = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as unknown as PostRow;
      return reply.send({ post: updated });
    },
  );

  /**
   * PATCH /api/admin/posts/:id/toggle-publish
   * Admin only. Toggles between draft and published status.
   */
  app.patch(
    '/api/admin/posts/:id/toggle-publish',
    { preHandler: [requireAuth, requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const paramResult = PostIdParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        return reply.code(400).send({ error: 'Invalid post ID.' });
      }

      const { id } = paramResult.data;
      const db = getDb();

      const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as unknown as PostRow | undefined;
      if (!existing) {
        return reply.code(404).send({ error: 'Post not found.' });
      }

      const now = new Date().toISOString();
      const newStatus = existing.status === 'published' ? 'draft' : 'published';
      const publishedAt = newStatus === 'published' ? now : existing.published_at;

      db.prepare(`UPDATE posts SET status = ?, updated_at = ?, published_at = ? WHERE id = ?`).run(
        newStatus, now, publishedAt, id,
      );

      const updated = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as unknown as PostRow;
      return reply.send({ post: updated });
    },
  );

  /**
   * DELETE /api/admin/posts/:id
   * Admin only. Permanently deletes a post.
   */
  app.delete(
    '/api/admin/posts/:id',
    { preHandler: [requireAuth, requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const paramResult = PostIdParamSchema.safeParse(request.params);
      if (!paramResult.success) {
        return reply.code(400).send({ error: 'Invalid post ID.' });
      }

      const { id } = paramResult.data;
      const db = getDb();

      const result = db.prepare('DELETE FROM posts WHERE id = ?').run(id);
      if (result.changes === 0) {
        return reply.code(404).send({ error: 'Post not found.' });
      }

      return reply.code(204).send();
    },
  );
}
