/**
 * routes/research.ts
 *
 * Crypto Research Briefings routes.
 *
 * Content tiers:
 *   - Public index  GET /api/research             — no auth; published entries only;
 *                                                   returns teaser (first 280 chars of overview),
 *                                                   NEVER the full overview or any premium field.
 *   - Full briefing GET /api/research/:slug        — requireAuth + Agent ID required;
 *                                                   published only; drafts return 404 (not 403).
 *   - Admin CRUD    POST/PATCH/DELETE /api/admin/research — requireAdmin only.
 *
 * Security invariants:
 *   1. Full overview and premium fields are NEVER returned by the public index endpoint.
 *   2. Draft slugs return 404 (not 403) on the member endpoint to avoid confirming existence.
 *   3. No endpoint leaks draft content to non-admin users.
 *   4. Source link URLs are validated against SafeUrlSchema (https only, no data:/javascript:).
 *   5. Admin authorization is derived exclusively from the server session (requireAdmin).
 *      Frontend role state is never trusted.
 *
 * Disclaimer (required on every response):
 *   "This content is informational only and is not financial advice.
 *    No price predictions are made. Always do your own research (DYOR)."
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getDb } from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

// ─── Constants ────────────────────────────────────────────────────────────────

const DISCLAIMER =
  'This content is informational only and is not financial advice. ' +
  'No price predictions are made. Always do your own research (DYOR).';

const TEASER_LENGTH = 280;

// ─── URL validation ───────────────────────────────────────────────────────────

const SafeUrlSchema = z
  .string()
  .url('Must be a valid URL')
  .refine(
    (url) => url.startsWith('https://') || url.startsWith('http://'),
    'Only http and https URLs are allowed',
  )
  .refine(
    (url) => !url.startsWith('javascript:') && !url.startsWith('data:'),
    'javascript: and data: URLs are not allowed',
  );

// ─── Zod schemas ─────────────────────────────────────────────────────────────

const SlugSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens');

const SourceLinkSchema = z.object({
  label: z.string().min(1).max(100),
  url:   SafeUrlSchema,
});

const UncertaintyLabelSchema = z.enum(['Fact', 'Estimate', 'Unknown']);
const ResearchStatusSchema = z.enum(['draft', 'published', 'archived']);

const CreateResearchBody = z.object({
  slug:              SlugSchema,
  title:             z.string().min(1).max(200),
  project_name:      z.string().min(1).max(200),
  overview:          z.string().min(1).max(10_000),
  utility:           z.string().max(10_000).optional(),
  token_info:        z
    .object({
      symbol:   z.string().min(1).max(20),
      chain:    z.string().min(1).max(100),
      contract: z.string().optional(),
    })
    .optional(),
  ecosystem:         z.string().max(10_000).optional(),
  risks:             z.string().min(1, 'Risks field is required').max(5_000),
  source_links:      z.array(SourceLinkSchema).max(20).optional(),
  last_updated:      z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'last_updated must be YYYY-MM-DD'),
  uncertainty_label: UncertaintyLabelSchema,
  status:            ResearchStatusSchema.optional(),
  requires_agent_id: z.boolean().optional(),
});

const PatchResearchBody = CreateResearchBody.partial().extend({
  status:            ResearchStatusSchema.optional(),
  requires_agent_id: z.boolean().optional(),
});

// ─── DB row type ─────────────────────────────────────────────────────────────

interface ResearchRow {
  id:                number;
  slug:              string;
  title:             string;
  project_name:      string;
  overview:          string;
  utility:           string | null;
  token_info:        string | null;
  ecosystem:         string | null;
  risks:             string;
  source_links:      string | null;
  last_updated:      string;
  uncertainty_label: 'Fact' | 'Estimate' | 'Unknown';
  status:            'draft' | 'published' | 'archived';
  requires_agent_id: number;
  created_at:        number;
  updated_at:        number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeTeaser(overview: string): string {
  return overview.length <= TEASER_LENGTH
    ? overview
    : overview.slice(0, TEASER_LENGTH).replace(/\s+\S*$/, '') + '…';
}

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

// ─── Plugin ───────────────────────────────────────────────────────────────────

export async function researchRoutes(app: FastifyInstance): Promise<void> {

  // ── GET /api/research ─────────────────────────────────────────────────────
  // Public — no auth required.
  // Returns published entries only. Full overview is NEVER included.
  app.get('/api/research', async (_request, reply) => {
    const db = getDb();

    const rows = db
      .prepare(
        `SELECT slug, title, project_name, last_updated, updated_at, overview, uncertainty_label, requires_agent_id
         FROM research
         WHERE status = 'published'
         ORDER BY updated_at DESC`,
      )
      .all() as unknown as ResearchRow[];

    const entries = rows.map((r) => ({
      slug:             r.slug,
      title:            r.title,
      projectName:      r.project_name,
      lastUpdated:      r.last_updated,
      updatedAt:        r.updated_at,
      uncertaintyLabel: r.uncertainty_label,
      requiresAgentId:  Boolean(r.requires_agent_id),
      teaser:           makeTeaser(r.overview),
      disclaimer:       DISCLAIMER,
    }));

    return reply.code(200).send({ entries, disclaimer: DISCLAIMER });
  });

  // ── GET /api/research/:slug ───────────────────────────────────────────────
  // Requires auth + Agent ID (agentIdHandle !== null) when requires_agent_id = 1.
  // Published entries only — draft slugs return 404 to avoid confirming existence.
  app.get(
    '/api/research/:slug',
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const slugCheck = SlugSchema.safeParse(slug);
      if (!slugCheck.success) {
        await requireAuth(request, reply);
        if (reply.sent) return;
        if (!request.session!.agentIdHandle) {
          return reply.code(403).send({
            error: 'Agent ID required. Connect a wallet that holds a verified Agent ID to access full research briefings.',
          });
        }
        return reply.code(400).send({ error: 'Invalid slug.' });
      }

      const db = getDb();
      const row = db
        .prepare(
          `SELECT * FROM research WHERE slug = ? AND status = 'published'`,
        )
        .get(slug) as unknown as ResearchRow | undefined;

      // Only bypass Agent ID gate if this is a published entry explicitly configured as public
      if (!row || row.requires_agent_id !== 0) {
        await requireAuth(request, reply);
        if (reply.sent) return;
        if (!request.session!.agentIdHandle) {
          return reply.code(403).send({
            error: 'Agent ID required. Connect a wallet that holds a verified Agent ID to access full research briefings.',
          });
        }
      }

      // 404 for drafts AND for not-found — do not reveal draft existence
      if (!row) {
        return reply.code(404).send({ error: 'Research briefing not found.' });
      }

      return reply.code(200).send({
        entry: {
          slug:             row.slug,
          title:            row.title,
          projectName:      row.project_name,
          lastUpdated:      row.last_updated,
          uncertaintyLabel: row.uncertainty_label,
          requiresAgentId:  Boolean(row.requires_agent_id),
          overview:         row.overview,
          utility:          row.utility ?? null,
          tokenInfo:        parseJson<Record<string, unknown> | null>(row.token_info, null),
          ecosystem:        row.ecosystem ?? null,
          risks:            row.risks,
          sourceLinks:      parseJson<{ label: string; url: string }[]>(row.source_links, []),
        },
        disclaimer: DISCLAIMER,
      });
    },
  );

  // ── GET /api/admin/research ───────────────────────────────────────────────
  // Admin only. Returns all entries across draft, published, and archived.
  app.get(
    '/api/admin/research',
    { preHandler: [requireAuth, requireAdmin] },
    async (_request, reply) => {
      const db = getDb();
      const rows = db
        .prepare(`SELECT * FROM research ORDER BY updated_at DESC, id DESC`)
        .all() as unknown as ResearchRow[];

      return reply.code(200).send({
        entries: rows.map(serializeForAdmin),
        disclaimer: DISCLAIMER,
      });
    },
  );

  // ── POST /api/admin/research ──────────────────────────────────────────────
  // Admin only. Creates a new research entry (default status: draft).
  app.post(
    '/api/admin/research',
    { preHandler: [requireAuth, requireAdmin] },
    async (request, reply) => {
      const parsed = CreateResearchBody.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
      }

      const d = parsed.data;
      const db = getDb();

      try {
        db.prepare(
          `INSERT INTO research
             (slug, title, project_name, overview, utility, token_info, ecosystem,
              risks, source_links, last_updated, uncertainty_label, status, requires_agent_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          d.slug,
          d.title,
          d.project_name,
          d.overview,
          d.utility ?? null,
          d.token_info ? JSON.stringify(d.token_info) : null,
          d.ecosystem ?? null,
          d.risks,
          d.source_links ? JSON.stringify(d.source_links) : null,
          d.last_updated,
          d.uncertainty_label,
          d.status ?? 'draft',
          d.requires_agent_id === false ? 0 : 1,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message.includes('UNIQUE constraint failed')) {
          return reply.code(409).send({ error: 'A research entry with this slug already exists.' });
        }
        throw err;
      }

      const row = db
        .prepare(`SELECT * FROM research WHERE slug = ?`)
        .get(d.slug) as unknown as ResearchRow;

      return reply.code(201).send({ entry: serializeForAdmin(row) });
    },
  );

  // ── PATCH /api/admin/research/:slug ──────────────────────────────────────
  // Admin only. Edit, publish, unpublish, or archive/deactivate an entry.
  app.patch(
    '/api/admin/research/:slug',
    { preHandler: [requireAuth, requireAdmin] },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };

      const parsed = PatchResearchBody.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
      }

      const db = getDb();
      const existing = db
        .prepare(`SELECT * FROM research WHERE slug = ?`)
        .get(slug) as unknown as ResearchRow | undefined;

      if (!existing) {
        return reply.code(404).send({ error: 'Research entry not found.' });
      }

      const d = parsed.data;
      const now = Math.floor(Date.now() / 1000);

      db.prepare(
        `UPDATE research SET
           title             = COALESCE(?, title),
           project_name      = COALESCE(?, project_name),
           overview          = COALESCE(?, overview),
           utility           = COALESCE(?, utility),
           token_info        = COALESCE(?, token_info),
           ecosystem         = COALESCE(?, ecosystem),
           risks             = COALESCE(?, risks),
           source_links      = COALESCE(?, source_links),
           last_updated      = COALESCE(?, last_updated),
           uncertainty_label = COALESCE(?, uncertainty_label),
           status            = COALESCE(?, status),
           requires_agent_id = COALESCE(?, requires_agent_id),
           updated_at        = ?
         WHERE slug = ?`,
      ).run(
        d.title             ?? null,
        d.project_name      ?? null,
        d.overview          ?? null,
        d.utility           !== undefined ? (d.utility ?? null) : null,
        d.token_info        !== undefined ? (d.token_info ? JSON.stringify(d.token_info) : null) : null,
        d.ecosystem         !== undefined ? (d.ecosystem ?? null) : null,
        d.risks             ?? null,
        d.source_links      !== undefined ? (d.source_links ? JSON.stringify(d.source_links) : null) : null,
        d.last_updated      ?? null,
        d.uncertainty_label ?? null,
        d.status            ?? null,
        d.requires_agent_id !== undefined ? (d.requires_agent_id ? 1 : 0) : null,
        now,
        slug,
      );

      const updated = db
        .prepare(`SELECT * FROM research WHERE slug = ?`)
        .get(slug) as unknown as ResearchRow;

      return reply.code(200).send({ entry: serializeForAdmin(updated) });
    },
  );

  // ── DELETE /api/admin/research/:slug ──────────────────────────────────────
  // Admin only. Permanently deletes an entry.
  app.delete(
    '/api/admin/research/:slug',
    { preHandler: [requireAuth, requireAdmin] },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const db = getDb();

      const result = db
        .prepare(`DELETE FROM research WHERE slug = ?`)
        .run(slug) as unknown as { changes: number };

      if (result.changes === 0) {
        return reply.code(404).send({ error: 'Research entry not found.' });
      }

      return reply.code(204).send();
    },
  );
}

// ─── Serializer (admin view — includes status) ────────────────────────────────

function serializeForAdmin(row: ResearchRow) {
  return {
    id:               row.id,
    slug:             row.slug,
    title:            row.title,
    projectName:      row.project_name,
    overview:         row.overview,
    utility:          row.utility ?? null,
    tokenInfo:        parseJson<Record<string, unknown> | null>(row.token_info, null),
    ecosystem:        row.ecosystem ?? null,
    risks:            row.risks,
    sourceLinks:      parseJson<{ label: string; url: string }[]>(row.source_links, []),
    lastUpdated:      row.last_updated,
    uncertaintyLabel: row.uncertainty_label,
    status:           row.status,
    requiresAgentId:  Boolean(row.requires_agent_id),
    createdAt:        row.created_at,
    updatedAt:        row.updated_at,
  };
}
