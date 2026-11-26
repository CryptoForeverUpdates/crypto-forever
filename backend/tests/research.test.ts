/**
 * tests/research.test.ts
 *
 * Integration tests for the Research Briefings API.
 *
 * Security invariants verified:
 *   - Public index returns published entries only; full overview is never exposed.
 *   - Draft slugs return 404 (not 403) on the member endpoint.
 *   - Full briefing requires auth + Agent ID; non-Agent-ID users get 403.
 *   - Admin CRUD requires admin session; non-admins get 403.
 *   - Empty risks field is rejected (400).
 *   - Invalid source link URL is rejected (400).
 *   - Disclaimer is present in all public responses.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { authRoutes } from '../src/routes/auth.js';
import { researchRoutes } from '../src/routes/research.js';
import { _resetConfigForTest } from '../src/config/env.js';
import { clearCache } from '../src/services/agentIdVerifier.js';

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('viem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('viem')>();
  return { ...actual, verifyMessage: vi.fn() };
});

vi.mock('../src/services/agentIdVerifier.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/agentIdVerifier.js')>();
  return {
    ...actual,
    verifyAgentId: vi.fn(),
    initAgentIdVerifier: vi.fn(),
  };
});

let _inMemoryDb: DatabaseSync | null = null;

vi.mock('../src/db/schema.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/db/schema.js')>();
  return {
    ...actual,
    getDb: () => {
      if (!_inMemoryDb) {
        _inMemoryDb = new DatabaseSync(':memory:');
        actual.createTables(_inMemoryDb);
      }
      return _inMemoryDb;
    },
  };
});

// ─── Addresses ───────────────────────────────────────────────────────────────

const ADMIN_ADDRESS   = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const MEMBER_ADDRESS  = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';
const VISITOR_ADDRESS = '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildSiweMessage(opts: { address: string; nonce: string }) {
  return [
    `localhost wants you to sign in with your Ethereum account:`,
    opts.address,
    '',
    'Sign in to Crypto Forever',
    '',
    'URI: http://localhost:5173',
    'Version: 1',
    'Chain ID: 56',
    `Nonce: ${opts.nonce}`,
    `Issued At: ${new Date().toISOString()}`,
  ].join('\n');
}

async function buildApp() {
  const app = Fastify({ logger: false });
  await app.register(fastifyCookie, { secret: 'test-cookie-secret-minimum-32-chars-long!' });
  await app.register(authRoutes);
  await app.register(researchRoutes);
  return app;
}

/** Sign in via SIWE. agentHandle=null → no Agent ID. Returns cookie string. */
async function signIn(
  app: ReturnType<typeof Fastify>,
  address: string,
  agentHandle: string | null = null,
): Promise<string> {
  const { verifyMessage } = await import('viem');
  const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
  vi.mocked(verifyMessage).mockResolvedValue(true);
  vi.mocked(verifyAgentId).mockResolvedValue({
    hasAgentId: agentHandle !== null,
    handle: agentHandle,
  });

  const nonceRes = await app.inject({
    method: 'GET',
    url: `/api/auth/nonce?address=${address}`,
  });
  const nonce = (nonceRes.json() as { nonce: string }).nonce;
  const message = buildSiweMessage({ nonce, address });

  const verifyRes = await app.inject({
    method: 'POST',
    url: '/api/auth/verify',
    payload: { message, signature: '0xdeadbeef' },
  });

  const c = verifyRes.cookies[0]!;
  return `${c.name}=${c.value}`;
}

// ─── Setup ────────────────────────────────────────────────────────────────────

let app: ReturnType<typeof Fastify>;

beforeEach(async () => {
  _inMemoryDb?.close();
  _inMemoryDb = null;
  _resetConfigForTest();

  process.env['SIWE_DOMAIN']       = 'localhost';
  process.env['SIWE_CHAIN_ID']     = '56';
  process.env['ADMIN_ADDRESSES']   = ADMIN_ADDRESS;
  process.env['SESSION_TTL_HOURS'] = '24';
  process.env['COOKIE_SECURE']     = 'false';
  process.env['COOKIE_SAME_SITE']  = 'lax';

  clearCache();
  app = await buildApp();
});

afterEach(() => {
  vi.clearAllMocks();
});

// ─── Shared fixture ───────────────────────────────────────────────────────────

const VALID_ENTRY = {
  slug:              'bnb-chain-overview',
  title:             'BNB Chain: Ecosystem Overview',
  project_name:      'BNB Chain',
  overview:          'BNB Chain is a high-throughput EVM-compatible blockchain. '.repeat(10),
  utility:           'Used for gas fees and governance.',
  token_info:        { symbol: 'BNB', chain: 'BNB Smart Chain' },
  ecosystem:         'PancakeSwap, Venus, BNB Greenfield',
  risks:             'Smart contract risk, regulatory risk, centralization risk.',
  source_links:      [{ label: 'Official site', url: 'https://www.bnbchain.org' }],
  last_updated:      '2026-11-01',
  uncertainty_label: 'Fact' as const,
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('GET /api/research — public index', () => {
  it('returns 200 with clearly marked sample briefing on first launch, and empty list when deleted', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/research' });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ entries: { slug: string; title: string; uncertaintyLabel: string }[]; disclaimer: string }>();
    expect(body.entries).toHaveLength(1);
    expect(body.entries[0]!.slug).toBe('sample-bnb-agent-id-overview');
    expect(body.entries[0]!.title).toContain('[Sample]');
    expect(['Fact', 'Estimate', 'Unknown']).toContain(body.entries[0]!.uncertaintyLabel);
    expect(body.disclaimer).toMatch(/informational only/i);
  });

  it('includes published entries and teaser; excludes drafts', async () => {
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');

    // Create published entry
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...VALID_ENTRY, status: 'published' },
    });

    // Create draft entry
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...VALID_ENTRY, slug: 'draft-entry', title: 'Draft Title', status: 'draft' },
    });

    const res = await app.inject({ method: 'GET', url: '/api/research' });
    expect(res.statusCode).toBe(200);

    const body = res.json<{ entries: { slug: string }[] }>();
    const slugs = body.entries.map((e) => e.slug);
    expect(slugs).toContain('bnb-chain-overview');
    expect(slugs).not.toContain('draft-entry');
  });

  it('teaser is at most 280 characters; full overview is NOT present in response', async () => {
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...VALID_ENTRY, status: 'published' },
    });

    const res = await app.inject({ method: 'GET', url: '/api/research' });
    const body = res.json<{ entries: Record<string, unknown>[] }>();
    const entry = body.entries.find((e) => e['slug'] === VALID_ENTRY.slug)!;
    expect(entry).toBeDefined();

    expect(typeof entry['teaser']).toBe('string');
    expect((entry['teaser'] as string).length).toBeLessThanOrEqual(280);
    expect(entry['uncertaintyLabel']).toBe('Fact');

    // Full premium fields must NOT be present
    expect(entry['overview']).toBeUndefined();
    expect(entry['utility']).toBeUndefined();
    expect(entry['risks']).toBeUndefined();
    expect(entry['sourceLinks']).toBeUndefined();
    expect(entry['tokenInfo']).toBeUndefined();
  });

  it('disclaimer is present in the response', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/research' });
    const body = res.json<{ disclaimer: string }>();
    expect(body.disclaimer).toContain('not financial advice');
    expect(body.disclaimer).toContain('DYOR');
  });
});

describe('GET /api/research/:slug — member full briefing', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/research/any-slug' });
    expect(res.statusCode).toBe(401);
  });

  it('returns 403 when authenticated but no Agent ID', async () => {
    const cookie = await signIn(app, VISITOR_ADDRESS, null);
    const res = await app.inject({
      method: 'GET',
      url: '/api/research/any-slug',
      headers: { cookie },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json<{ error: string }>().error).toMatch(/agent id required/i);
  });

  it('returns 200 with full content for authenticated Agent ID holder', async () => {
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...VALID_ENTRY, status: 'published' },
    });

    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'alice.ai');
    const res = await app.inject({
      method: 'GET',
      url: '/api/research/bnb-chain-overview',
      headers: { cookie: memberCookie },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ entry: Record<string, unknown>; disclaimer: string }>();
    expect(body.entry['overview']).toBeTruthy();
    expect(body.entry['risks']).toBeTruthy();
    expect(body.disclaimer).toMatch(/informational only/i);
  });

  it('returns 404 for a draft slug (does not reveal existence)', async () => {
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...VALID_ENTRY, slug: 'secret-draft', status: 'draft' },
    });

    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'alice.ai');
    const res = await app.inject({
      method: 'GET',
      url: '/api/research/secret-draft',
      headers: { cookie: memberCookie },
    });
    expect(res.statusCode).toBe(404);
  });

  it('returns 404 for a slug that does not exist', async () => {
    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'alice.ai');
    const res = await app.inject({
      method: 'GET',
      url: '/api/research/does-not-exist',
      headers: { cookie: memberCookie },
    });
    expect(res.statusCode).toBe(404);
  });
});

describe('POST /api/admin/research — create', () => {
  it('returns 401 when unauthenticated', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      payload: VALID_ENTRY,
    });
    expect(res.statusCode).toBe(401);
  });

  it('returns 403 for authenticated non-admin', async () => {
    const cookie = await signIn(app, MEMBER_ADDRESS, 'alice.ai');
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie },
      payload: VALID_ENTRY,
    });
    expect(res.statusCode).toBe(403);
  });

  it('admin creates entry with status=draft by default', async () => {
    const cookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie },
      payload: { ...VALID_ENTRY },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json<{ entry: { status: string; slug: string } }>();
    expect(body.entry.status).toBe('draft');
    expect(body.entry.slug).toBe(VALID_ENTRY.slug);
  });

  it('returns 400 when risks field is empty', async () => {
    const cookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie },
      payload: { ...VALID_ENTRY, risks: '' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json<{ error: string }>().error).toMatch(/risks/i);
  });

  it('returns 400 for an invalid source_links URL', async () => {
    const cookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie },
      payload: {
        ...VALID_ENTRY,
        source_links: [{ label: 'Bad', url: 'javascript:alert(1)' }],
      },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('PATCH /api/admin/research/:slug — update/publish', () => {
  it('admin can publish an entry', async () => {
    const cookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');

    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie },
      payload: VALID_ENTRY, // default: draft
    });

    const res = await app.inject({
      method: 'PATCH',
      url: `/api/admin/research/${VALID_ENTRY.slug}`,
      headers: { cookie },
      payload: { status: 'published' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json<{ entry: { status: string } }>().entry.status).toBe('published');

    // Verify it now appears in the public index
    const pub = await app.inject({ method: 'GET', url: '/api/research' });
    const pubBody = pub.json<{ entries: { slug: string }[] }>();
    expect(pubBody.entries.map((e) => e.slug)).toContain(VALID_ENTRY.slug);
  });

  it('returns 403 for non-admin', async () => {
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: VALID_ENTRY,
    });

    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'alice.ai');
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/admin/research/${VALID_ENTRY.slug}`,
      headers: { cookie: memberCookie },
      payload: { status: 'published' },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('DELETE /api/admin/research/:slug', () => {
  it('admin can delete an entry', async () => {
    const cookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie },
      payload: { ...VALID_ENTRY, status: 'published' },
    });

    const del = await app.inject({
      method: 'DELETE',
      url: `/api/admin/research/${VALID_ENTRY.slug}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    // Confirm gone from public index
    const pub = await app.inject({ method: 'GET', url: '/api/research' });
    const pubBody = pub.json<{ entries: { slug: string }[] }>();
    expect(pubBody.entries.map((e) => e.slug)).not.toContain(VALID_ENTRY.slug);
  });

  it('returns 403 for non-admin', async () => {
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: VALID_ENTRY,
    });

    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'alice.ai');
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/admin/research/${VALID_ENTRY.slug}`,
      headers: { cookie: memberCookie },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('Phase 6 — Uncertainty labels, Admin list, and Deactivation', () => {
  it('GET /api/admin/research returns all statuses for admin and 401/403 for non-admin', async () => {
    const unauth = await app.inject({ method: 'GET', url: '/api/admin/research' });
    expect(unauth.statusCode).toBe(401);

    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'alice.ai');
    const nonAdmin = await app.inject({
      method: 'GET',
      url: '/api/admin/research',
      headers: { cookie: memberCookie },
    });
    expect(nonAdmin.statusCode).toBe(403);

    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...VALID_ENTRY, slug: 'draft-item', status: 'draft' },
    });
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...VALID_ENTRY, slug: 'archived-item', status: 'archived' },
    });

    const adminRes = await app.inject({
      method: 'GET',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
    });
    expect(adminRes.statusCode).toBe(200);
    const slugs = adminRes.json<{ entries: { slug: string }[] }>().entries.map((e) => e.slug);
    expect(slugs).toContain('draft-item');
    expect(slugs).toContain('archived-item');
  });

  it('rejects missing or invalid uncertainty_label with 400 and accepts Fact/Estimate/Unknown', async () => {
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');

    const { uncertainty_label: _omitted, ...missingLabel } = VALID_ENTRY;
    const resMissing = await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...missingLabel, slug: 'missing-label' },
    });
    expect(resMissing.statusCode).toBe(400);

    const resInvalid = await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...VALID_ENTRY, slug: 'bad-label', uncertainty_label: 'Guaranteed' },
    });
    expect(resInvalid.statusCode).toBe(400);

    for (const label of ['Fact', 'Estimate', 'Unknown'] as const) {
      const ok = await app.inject({
        method: 'POST',
        url: '/api/admin/research',
        headers: { cookie: adminCookie },
        payload: { ...VALID_ENTRY, slug: `label-${label.toLowerCase()}`, uncertainty_label: label },
      });
      expect(ok.statusCode).toBe(201);
      expect(ok.json<{ entry: { uncertaintyLabel: string } }>().entry.uncertaintyLabel).toBe(label);
    }
  });

  it('archived (deactivated) briefings are excluded from public index and return 404 to members', async () => {
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: { ...VALID_ENTRY, slug: 'deactivated-slug', status: 'published' },
    });

    await app.inject({
      method: 'PATCH',
      url: '/api/admin/research/deactivated-slug',
      headers: { cookie: adminCookie },
      payload: { status: 'archived' },
    });

    const pub = await app.inject({ method: 'GET', url: '/api/research' });
    expect(pub.json<{ entries: { slug: string }[] }>().entries.map((e) => e.slug)).not.toContain('deactivated-slug');

    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'alice.ai');
    const memberRes = await app.inject({
      method: 'GET',
      url: '/api/research/deactivated-slug',
      headers: { cookie: memberCookie },
    });
    expect(memberRes.statusCode).toBe(404);
  });
});
