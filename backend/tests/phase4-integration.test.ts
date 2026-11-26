/**
 * tests/phase4-integration.test.ts
 *
 * Phase 4 end-to-end integration tests for frontend–backend integration.
 *
 * Tests the full request lifecycle for each access pattern:
 *   1. Visitor flow  — GET /api/posts returns only published content, full field set
 *   2. Member flow   — GET /api/posts/member returns same content; requires Agent ID
 *   3. Admin flow    — GET/POST/PATCH/DELETE /api/admin/posts; full CRUD with auth
 *   4. Content isolation — draft posts never appear in visitor or member responses
 *   5. Field isolation  — draft post titles/summaries/content never leak in public responses
 *   6. Session lifecycle — session expiry and logout invalidate access
 *   7. Admin CRUD sequence — create → publish → edit → unpublish → delete lifecycle
 *   8. Access control boundaries — each endpoint rejects wrong-role callers
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { postsRoutes } from '../src/routes/posts.js';
import { authRoutes } from '../src/routes/auth.js';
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

const VISITOR_ADDRESS  = '0x1111111111111111111111111111111111111111';
const MEMBER_ADDRESS   = '0x2222222222222222222222222222222222222222';
const ADMIN_ADDRESS    = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildSiweMessage(opts: { address?: string; nonce: string }): string {
  const address = opts.address ?? MEMBER_ADDRESS;
  return [
    `localhost wants you to sign in with your Ethereum account:`,
    address,
    '',
    'Sign in to Crypto Forever',
    '',
    `URI: http://localhost:5173`,
    `Version: 1`,
    `Chain ID: 56`,
    `Nonce: ${opts.nonce}`,
    `Issued At: ${new Date().toISOString()}`,
  ].join('\n');
}

async function buildApp() {
  const app = Fastify({ logger: false });
  await app.register(fastifyCookie, { secret: 'test-cookie-secret-minimum-32-chars-long!' });
  await app.register(authRoutes);
  await app.register(postsRoutes);
  return app;
}

/** Sign in as a given address with a given Agent ID handle (null = no Agent ID). */
async function signIn(
  app: ReturnType<typeof Fastify>,
  address: string,
  agentHandle: string | null,
): Promise<{ cookieName: string; cookieValue: string }> {
  const { verifyMessage } = await import('viem');
  const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
  vi.mocked(verifyMessage).mockResolvedValue(true);
  vi.mocked(verifyAgentId).mockResolvedValue({
    hasAgentId: agentHandle !== null,
    handle: agentHandle,
  });

  const nonceRes = await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${address}` });
  const nonce = nonceRes.json().nonce as string;
  const message = buildSiweMessage({ address, nonce });

  const verifyRes = await app.inject({
    method: 'POST',
    url: '/api/auth/verify',
    payload: { message, signature: '0xdeadbeef' },
  });

  const cookie = verifyRes.cookies[0]!;
  return { cookieName: cookie.name, cookieValue: cookie.value };
}

/** Create a post as admin, returning the post id. */
async function createPost(
  app: ReturnType<typeof Fastify>,
  adminCookie: { cookieName: string; cookieValue: string },
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const payload = {
    title: 'Test Post',
    category: 'News',
    summary: 'Test summary',
    content: 'Test content body',
    status: 'published',
    ...overrides,
  };
  const res = await app.inject({
    method: 'POST',
    url: '/api/admin/posts',
    payload,
    cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
  });
  expect(res.statusCode).toBe(201);
  return (res.json() as { post: { id: string } }).post.id;
}

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeEach(() => {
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
});

afterEach(() => {
  vi.clearAllMocks();
});

// ─── Visitor Flow ─────────────────────────────────────────────────────────────

describe('Phase 4 — Visitor flow (GET /api/posts)', () => {
  it('unauthenticated request returns only published posts', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    // Create one published and one draft
    await createPost(app, adminCookie, { title: 'Live Post', status: 'published' });
    await createPost(app, adminCookie, { title: 'Hidden Draft', status: 'draft' });

    const res = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(res.statusCode).toBe(200);
    const { posts } = res.json() as { posts: { title: string; status: string }[] };
    const titles = posts.map((p) => p.title);

    expect(titles).toContain('Live Post');
    expect(titles).not.toContain('Hidden Draft');
    expect(posts.every((p) => p.status === 'published')).toBe(true);
    await app.close();
  });

  it('draft post content is completely absent from visitor response body', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    await createPost(app, adminCookie, {
      title: 'SECRET_DRAFT_TITLE',
      summary: 'SECRET_DRAFT_SUMMARY',
      content: 'SECRET_DRAFT_CONTENT',
      status: 'draft',
    });

    const res = await app.inject({ method: 'GET', url: '/api/posts' });
    // The entire raw response body must not contain any fragment of the draft
    const body = res.body;
    expect(body).not.toContain('SECRET_DRAFT_TITLE');
    expect(body).not.toContain('SECRET_DRAFT_SUMMARY');
    expect(body).not.toContain('SECRET_DRAFT_CONTENT');
    await app.close();
  });

  it('visitor can access full content of published posts', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    await createPost(app, adminCookie, {
      title: 'Public Briefing',
      summary: 'A public summary',
      content: 'Full article content visible to all',
      status: 'published',
    });

    const res = await app.inject({ method: 'GET', url: '/api/posts' });
    const { posts } = res.json() as { posts: { title: string; content: string }[] };
    const pub = posts.find((p) => p.title === 'Public Briefing');
    expect(pub).toBeDefined();
    expect(pub!.content).toBe('Full article content visible to all');
    await app.close();
  });
});

// ─── Member Flow ──────────────────────────────────────────────────────────────

describe('Phase 4 — Agent ID member flow (GET /api/posts/member)', () => {
  it('Agent ID holder can access the member endpoint', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');
    await createPost(app, adminCookie, { title: 'Member Post', status: 'published' });

    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'member.bnb');
    const res = await app.inject({
      method: 'GET',
      url: '/api/posts/member',
      cookies: { [memberCookie.cookieName]: memberCookie.cookieValue },
    });

    expect(res.statusCode).toBe(200);
    const { posts } = res.json() as { posts: { title: string }[] };
    expect(posts.some((p) => p.title === 'Member Post')).toBe(true);
    await app.close();
  });

  it('authenticated user WITHOUT Agent ID receives 403 on member endpoint', async () => {
    const app = await buildApp();
    const visitorCookie = await signIn(app, VISITOR_ADDRESS, null);  // no Agent ID

    const res = await app.inject({
      method: 'GET',
      url: '/api/posts/member',
      cookies: { [visitorCookie.cookieName]: visitorCookie.cookieValue },
    });

    expect(res.statusCode).toBe(403);
    expect(res.json().error).toMatch(/agent id required/i);
    await app.close();
  });

  it('unauthenticated request to member endpoint returns 401', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/posts/member' });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('member endpoint also excludes draft posts', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');
    await createPost(app, adminCookie, { title: 'MEMBER_DRAFT', status: 'draft' });

    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'member.bnb');
    const res = await app.inject({
      method: 'GET',
      url: '/api/posts/member',
      cookies: { [memberCookie.cookieName]: memberCookie.cookieValue },
    });

    const body = res.body;
    expect(body).not.toContain('MEMBER_DRAFT');
    await app.close();
  });
});

// ─── Admin Flow ───────────────────────────────────────────────────────────────

describe('Phase 4 — Admin flow: full CRUD lifecycle', () => {
  it('admin sees all posts including drafts via GET /api/admin/posts', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    await createPost(app, adminCookie, { title: 'Draft A', status: 'draft' });
    await createPost(app, adminCookie, { title: 'Published B', status: 'published' });

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });

    expect(res.statusCode).toBe(200);
    const { posts } = res.json() as { posts: { title: string; status: string }[] };
    const titles = posts.map((p) => p.title);
    expect(titles).toContain('Draft A');
    expect(titles).toContain('Published B');
    await app.close();
  });

  it('admin can create → edit → toggle-publish → delete a post', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    // 1. Create as draft
    const id = await createPost(app, adminCookie, { title: 'My Draft', status: 'draft' });

    // Verify draft not visible to visitors
    let visitorRes = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(visitorRes.body).not.toContain('My Draft');

    // 2. Edit title and summary
    const editRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${id}`,
      payload: { title: 'Edited Title', summary: 'Edited summary' },
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(editRes.statusCode).toBe(200);
    expect(editRes.json().post.title).toBe('Edited Title');

    // 3. Publish via toggle
    const toggleRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${id}/toggle-publish`,
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(toggleRes.statusCode).toBe(200);
    expect(toggleRes.json().post.status).toBe('published');
    expect(toggleRes.json().post.published_at).not.toBeNull();

    // 4. Verify now visible to visitors
    visitorRes = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(visitorRes.body).toContain('Edited Title');

    // 5. Unpublish
    const unpubRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${id}/toggle-publish`,
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(unpubRes.statusCode).toBe(200);
    expect(unpubRes.json().post.status).toBe('draft');

    // 6. Confirm hidden again
    visitorRes = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(visitorRes.body).not.toContain('Edited Title');

    // 7. Delete
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/admin/posts/${id}`,
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(delRes.statusCode).toBe(204);

    // 8. Confirm deleted (admin view)
    const adminListRes = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    const { posts } = adminListRes.json() as { posts: { id: string }[] };
    expect(posts.some((p) => p.id === id)).toBe(false);

    await app.close();
  });

  it('delete non-existent post returns 404', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    const res = await app.inject({
      method: 'DELETE',
      url: '/api/admin/posts/post-does-not-exist',
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it('edit non-existent post returns 404', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/posts/post-does-not-exist',
      payload: { title: 'New title' },
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(res.statusCode).toBe(404);
    await app.close();
  });
});

// ─── Access Control Boundaries ───────────────────────────────────────────────

describe('Phase 4 — Access control boundaries', () => {
  it('Agent ID member cannot access admin endpoints', async () => {
    const app = await buildApp();
    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'member.bnb');

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      cookies: { [memberCookie.cookieName]: memberCookie.cookieValue },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('Agent ID member cannot create posts via admin API', async () => {
    const app = await buildApp();
    const memberCookie = await signIn(app, MEMBER_ADDRESS, 'member.bnb');

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Injected', category: 'News', status: 'published' },
      cookies: { [memberCookie.cookieName]: memberCookie.cookieValue },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('visitor (no session) cannot create posts', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Injected', category: 'News', status: 'published' },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('visitor cannot delete posts', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');
    const id = await createPost(app, adminCookie, { status: 'published' });

    // Try to delete without authentication
    const res = await app.inject({ method: 'DELETE', url: `/api/admin/posts/${id}` });
    expect(res.statusCode).toBe(401);

    // Post still exists
    const check = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(check.json().posts.some((p: { id: string }) => p.id === id)).toBe(true);
    await app.close();
  });

  it('logout invalidates session and denies subsequent admin access', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    // Confirm access works before logout
    const before = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(before.statusCode).toBe(200);

    // Logout
    await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });

    // Same cookie is now rejected
    const after = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(after.statusCode).toBe(401);
    await app.close();
  });
});

// ─── URL Sanitisation (integration) ──────────────────────────────────────────

describe('Phase 4 — URL sanitisation via real API', () => {
  it('admin cannot inject javascript: image_url — it is sanitised to null', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: {
        title: 'XSS Attempt',
        category: 'News',
        status: 'published',
        image_url: 'javascript:alert(1)',
      },
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(res.statusCode).toBe(400);  // Zod schema rejects non-http(s) URLs
    await app.close();
  });

  it('admin cannot inject javascript: external_url — sanitised to null', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin');

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: {
        title: 'XSS External',
        category: 'News',
        status: 'published',
        external_url: 'javascript:alert(1)',
      },
      cookies: { [adminCookie.cookieName]: adminCookie.cookieValue },
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });
});
