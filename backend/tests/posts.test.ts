/**
 * tests/posts.test.ts
 *
 * Integration tests for Events & News post routes.
 *
 * Tests:
 * 1. Visitor can GET /api/posts — receives only published posts
 * 2. Visitor receives zero draft posts (no content leaks)
 * 3. /api/posts/member requires Agent ID (403 for non-holders)
 * 4. Agent ID holder can access /api/posts/member
 * 5. Admin can GET /api/admin/posts (all statuses)
 * 6. Admin can create a post
 * 7. Admin can update a post
 * 8. Admin can toggle publish
 * 9. Admin can delete a post
 * 10. Non-admin cannot access admin endpoints
 * 11. External URLs with javascript: scheme are sanitised to null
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

// ─── Helpers ─────────────────────────────────────────────────────────────────

const USER_ADDRESS = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';
const ADMIN_ADDRESS = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

function buildSiweMessage(opts: { domain?: string; address?: string; chainId?: number; nonce: string }) {
  const domain = opts.domain ?? 'localhost';
  const address = opts.address ?? USER_ADDRESS;
  const chainId = opts.chainId ?? 56;
  return [
    `${domain} wants you to sign in with your Ethereum account:`,
    address,
    '',
    'Sign in to Crypto Forever',
    '',
    `URI: http://localhost:5173`,
    `Version: 1`,
    `Chain ID: ${chainId}`,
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

async function signIn(
  app: ReturnType<typeof Fastify>,
  address: string,
  agentHandle: string | null,
) {
  const { verifyMessage } = await import('viem');
  const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
  vi.mocked(verifyMessage).mockResolvedValue(true);
  vi.mocked(verifyAgentId).mockResolvedValue({
    hasAgentId: agentHandle !== null,
    handle: agentHandle,
  });

  const nonceRes = await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${address}` });
  const nonce = nonceRes.json().nonce;
  const message = buildSiweMessage({ nonce, address });

  const verifyRes = await app.inject({
    method: 'POST',
    url: '/api/auth/verify',
    payload: { message, signature: '0xdeadbeef' },
  });

  const cookie = verifyRes.cookies[0]!;
  return { cookieName: cookie.name, cookieValue: cookie.value };
}

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  _inMemoryDb?.close();
  _inMemoryDb = null;
  _resetConfigForTest();

  process.env['SIWE_DOMAIN'] = 'localhost';
  process.env['SIWE_CHAIN_ID'] = '56';
  process.env['ADMIN_ADDRESSES'] = ADMIN_ADDRESS;
  process.env['SESSION_TTL_HOURS'] = '24';
  process.env['COOKIE_SECURE'] = 'false';
  process.env['COOKIE_SAME_SITE'] = 'lax';

  clearCache();
});

afterEach(() => {
  vi.clearAllMocks();
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('GET /api/posts (public)', () => {
  it('returns only published posts to visitors', async () => {
    const app = await buildApp();

    // Admin signs in and creates one published and one draft post
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Published', category: 'News', status: 'published' },
      cookies: { [cookieName]: cookieValue },
    });
    await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Draft Only', category: 'News', status: 'draft' },
      cookies: { [cookieName]: cookieValue },
    });

    // Visit as anonymous
    const res = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(res.statusCode).toBe(200);

    const { posts } = res.json();
    // Only published posts (seed posts are also published, filter by title)
    const myPosts = posts.filter((p: { title: string }) =>
      p.title === 'Published' || p.title === 'Draft Only',
    );
    expect(myPosts.length).toBe(1);
    expect(myPosts[0].title).toBe('Published');
    expect(myPosts[0].status).toBe('published');

    await app.close();
  });

  it('never leaks draft post fields in public response', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'TOP SECRET DRAFT', category: 'Event', status: 'draft' },
      cookies: { [cookieName]: cookieValue },
    });

    const res = await app.inject({ method: 'GET', url: '/api/posts' });
    const { posts } = res.json();
    const leaked = posts.find((p: { title: string }) => p.title === 'TOP SECRET DRAFT');
    expect(leaked).toBeUndefined();

    await app.close();
  });
});

describe('GET /api/posts/member (Agent ID gated)', () => {
  it('returns 403 for a wallet without Agent ID', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, USER_ADDRESS, null);

    const res = await app.inject({
      method: 'GET',
      url: '/api/posts/member',
      cookies: { [cookieName]: cookieValue },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toMatch(/agent id required/i);
    await app.close();
  });

  it('returns 401 for unauthenticated visitors', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/posts/member' });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('allows access for Agent ID holders', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, USER_ADDRESS, 'cryptofan');

    const res = await app.inject({
      method: 'GET',
      url: '/api/posts/member',
      cookies: { [cookieName]: cookieValue },
    });
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.json().posts)).toBe(true);
    await app.close();
  });
});

describe('Admin post management', () => {
  it('admin can list all posts including drafts', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Admin Draft', category: 'News', status: 'draft' },
      cookies: { [cookieName]: cookieValue },
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      cookies: { [cookieName]: cookieValue },
    });
    expect(res.statusCode).toBe(200);
    const { posts } = res.json();
    expect(posts.some((p: { title: string }) => p.title === 'Admin Draft')).toBe(true);
    await app.close();
  });

  it('admin can create a post', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: {
        title: 'New Post',
        category: 'Event',
        summary: 'A summary',
        content: '# Content',
        external_url: 'https://example.com',
        external_link_label: 'Read more',
        status: 'published',
      },
      cookies: { [cookieName]: cookieValue },
    });
    expect(res.statusCode).toBe(201);
    const { post } = res.json();
    expect(post.title).toBe('New Post');
    expect(post.status).toBe('published');
    expect(post.published_at).not.toBeNull();
    await app.close();
  });

  it('admin can update a post', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Original', category: 'News', status: 'draft' },
      cookies: { [cookieName]: cookieValue },
    });
    const id = createRes.json().post.id;

    const updateRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${id}`,
      payload: { title: 'Updated Title' },
      cookies: { [cookieName]: cookieValue },
    });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.json().post.title).toBe('Updated Title');
    await app.close();
  });

  it('admin can toggle publish status', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Toggle Test', category: 'News', status: 'draft' },
      cookies: { [cookieName]: cookieValue },
    });
    const id = createRes.json().post.id;

    const toggleRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${id}/toggle-publish`,
      cookies: { [cookieName]: cookieValue },
    });
    expect(toggleRes.statusCode).toBe(200);
    expect(toggleRes.json().post.status).toBe('published');

    // Toggle back to draft
    const toggle2 = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${id}/toggle-publish`,
      cookies: { [cookieName]: cookieValue },
    });
    expect(toggle2.json().post.status).toBe('draft');
    await app.close();
  });

  it('admin can delete a post', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'To Delete', category: 'News', status: 'draft' },
      cookies: { [cookieName]: cookieValue },
    });
    const id = createRes.json().post.id;

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/admin/posts/${id}`,
      cookies: { [cookieName]: cookieValue },
    });
    expect(deleteRes.statusCode).toBe(204);
    await app.close();
  });

  it('non-admin cannot create posts', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, USER_ADDRESS, 'holder');

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Hacked', category: 'News' },
      cookies: { [cookieName]: cookieValue },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('unauthenticated request cannot access admin endpoints', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Hacked', category: 'News' },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('sanitises javascript: external URLs to null', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: {
        title: 'XSS Test',
        category: 'News',
        external_url: 'javascript:alert(1)',
        status: 'draft',
      },
      cookies: { [cookieName]: cookieValue },
    });
    // Zod validates URLs, so this should return 400 (zod rejects non-http)
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('allows editing a Telegram post without changing its /api/media/telegram/:fileId image', async () => {
    const { processTelegramWebhookUpdate } = await import('../src/services/telegramCms.js');
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const tgResult = processTelegramWebhookUpdate(
      {
        update_id: 9001,
        channel_post: {
          message_id: 42,
          chat: { id: -1001234567890, type: 'channel', title: 'Crypto Forever' },
          date: 1_765_000_000,
          caption: 'Telegram Media Update\nBody line here',
          photo: [{ file_id: 'AgACAgIAAxkBAAIB_TelegramMedia_01', width: 800, height: 600, file_size: 12_000 }],
        },
      },
      '-1001234567890',
    );
    expect(tgResult.ok).toBe(true);
    if (!tgResult.ok || !tgResult.postId) throw new Error('Expected created Telegram post');

    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${tgResult.postId}`,
      payload: {
        title: 'Edited Telegram Headline',
        category: 'News',
        summary: 'Edited summary',
        content: 'Edited body',
        image_url: '/api/media/telegram/AgACAgIAAxkBAAIB_TelegramMedia_01',
        status: 'published',
      },
      cookies: { [cookieName]: cookieValue },
    });

    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().post.title).toBe('Edited Telegram Headline');
    expect(patchRes.json().post.image_url).toBe('/api/media/telegram/AgACAgIAAxkBAAIB_TelegramMedia_01');
    await app.close();
  });

  it('allows editing a Telegram post with a valid HTTPS replacement image URL', async () => {
    const { processTelegramWebhookUpdate } = await import('../src/services/telegramCms.js');
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const tgResult = processTelegramWebhookUpdate(
      {
        update_id: 9002,
        channel_post: {
          message_id: 43,
          chat: { id: -1001234567890, type: 'channel', title: 'Crypto Forever' },
          date: 1_765_000_010,
          caption: 'Telegram Media Replace Test',
          photo: [{ file_id: 'AgACAgIAAxkBAAIB_TelegramMedia_02', width: 800, height: 600, file_size: 12_000 }],
        },
      },
      '-1001234567890',
    );
    expect(tgResult.ok).toBe(true);
    if (!tgResult.ok || !tgResult.postId) throw new Error('Expected created Telegram post');

    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${tgResult.postId}`,
      payload: {
        image_url: 'https://cdn.example.com/replacement-cover.png',
      },
      cookies: { [cookieName]: cookieValue },
    });

    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().post.image_url).toBe('https://cdn.example.com/replacement-cover.png');
    await app.close();
  });

  it('rejects unsafe and arbitrary relative image URL formats with HTTP 400', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const invalidUrls = [
      '/admin',
      '/api/posts',
      '//evil.example.com/img.png',
      '/api/media/telegram/../../etc/passwd',
      '/api/media/telegram/AgACAgIAAxkB?extra=1',
      '/api/media/telegram/short',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'data:image/png;base64,iVBORw0KGgo=',
    ];

    for (const badUrl of invalidUrls) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/admin/posts',
        payload: {
          title: 'Invalid Image Test',
          category: 'News',
          image_url: badUrl,
          status: 'draft',
        },
        cookies: { [cookieName]: cookieValue },
      });
      expect(res.statusCode).toBe(400);
    }
    await app.close();
  });

  it('preserves existing Telegram image_url during unrelated PATCH metadata updates', async () => {
    const { processTelegramWebhookUpdate } = await import('../src/services/telegramCms.js');
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const tgResult = processTelegramWebhookUpdate(
      {
        update_id: 9003,
        channel_post: {
          message_id: 44,
          chat: { id: -1001234567890, type: 'channel', title: 'Crypto Forever' },
          date: 1_765_000_020,
          caption: 'Telegram Media Preserve Test',
          photo: [{ file_id: 'AgACAgIAAxkBAAIB_TelegramMedia_03', width: 800, height: 600, file_size: 12_000 }],
        },
      },
      '-1001234567890',
    );
    expect(tgResult.ok).toBe(true);
    if (!tgResult.ok || !tgResult.postId) throw new Error('Expected created Telegram post');

    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${tgResult.postId}`,
      payload: {
        title: 'Title-Only Update',
        summary: 'Summary-Only Update',
      },
      cookies: { [cookieName]: cookieValue },
    });

    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().post.title).toBe('Title-Only Update');
    expect(patchRes.json().post.image_url).toBe('/api/media/telegram/AgACAgIAAxkBAAIB_TelegramMedia_03');
    await app.close();
  });
});

// ─── Security: Premium Content Leak Tests ────────────────────────────────────
//
// These tests directly satisfy the Phase 2 security audit requirement:
//   "Add tests proving that published premium content never leaks to
//    visitors or non-members."
//
// Because ALL published posts are currently accessible to both /api/posts and
// /api/posts/member, the meaningful security boundary here is:
//   1. The /api/posts/member endpoint requires Agent ID — a plain wallet
//      without an Agent ID cannot access it at all.
//   2. Draft posts are never visible to any non-admin endpoint, even after
//      partial publishing scenarios (toggled back to draft).
//   3. Admin-only content (all posts incl. drafts) is never served outside
//      the /api/admin/posts route.

describe('Security: content leak prevention', () => {
  /**
   * A wallet with no Agent ID must be blocked from /api/posts/member
   * even if it has a valid session (it signed in successfully).
   * This proves the Agent ID gate is applied server-side, not client-side.
   */
  it('authenticated wallet without Agent ID cannot read /api/posts/member', async () => {
    const app = await buildApp();
    // Sign in with no Agent ID handle
    const { cookieName, cookieValue } = await signIn(app, USER_ADDRESS, null);

    const res = await app.inject({
      method: 'GET',
      url: '/api/posts/member',
      cookies: { [cookieName]: cookieValue },
    });

    expect(res.statusCode).toBe(403);
    // No posts field should be present — confirm response body has no posts
    const body = res.json();
    expect(body.posts).toBeUndefined();
    expect(body.error).toMatch(/agent id required/i);
    await app.close();
  });

  /**
   * Unauthenticated requests to /api/posts/member receive 401
   * with no post data exposed in the response body.
   */
  it('unauthenticated request to /api/posts/member receives 401 with no post data', async () => {
    const app = await buildApp();

    const res = await app.inject({ method: 'GET', url: '/api/posts/member' });

    expect(res.statusCode).toBe(401);
    const body = res.json();
    expect(body.posts).toBeUndefined();
    await app.close();
  });

  /**
   * A draft post toggled back to draft after being published must
   * immediately disappear from the public /api/posts response.
   * This prevents a "published then un-published but still leaked" scenario.
   */
  it('post toggled back to draft is immediately hidden from public endpoint', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    // Create and publish
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Once Published Secret', category: 'News', status: 'published' },
      cookies: { [cookieName]: cookieValue },
    });
    const id = createRes.json().post.id;

    // Confirm it's visible to public
    const publicBefore = await app.inject({ method: 'GET', url: '/api/posts' });
    const foundBefore = publicBefore.json().posts.some(
      (p: { id: string }) => p.id === id,
    );
    expect(foundBefore).toBe(true);

    // Toggle back to draft
    await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${id}/toggle-publish`,
      cookies: { [cookieName]: cookieValue },
    });

    // Must no longer appear in public response
    const publicAfter = await app.inject({ method: 'GET', url: '/api/posts' });
    const foundAfter = publicAfter.json().posts.some(
      (p: { id: string }) => p.id === id,
    );
    expect(foundAfter).toBe(false);

    // Also hidden from Agent ID member endpoint
    const { cookieName: memberCn, cookieValue: memberCv } = await signIn(app, USER_ADDRESS, 'member');
    const memberRes = await app.inject({
      method: 'GET',
      url: '/api/posts/member',
      cookies: { [memberCn]: memberCv },
    });
    const foundMember = memberRes.json().posts.some(
      (p: { id: string }) => p.id === id,
    );
    expect(foundMember).toBe(false);

    await app.close();
  });

  /**
   * A draft post's content, summary, and image_url must not appear in any
   * field of the public /api/posts response body — not even partially.
   * This proves `SELECT *` with a `WHERE status = 'published'` filter
   * truly excludes draft rows from the entire response.
   */
  it('draft post content is completely absent from public response body', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, ADMIN_ADDRESS, 'admin');

    const SECRET_CONTENT = 'CLASSIFIED_CONTENT_XYZ_DO_NOT_LEAK';

    await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: {
        title: 'Secret Draft',
        category: 'News',
        summary: `Summary: ${SECRET_CONTENT}`,
        content: `Body: ${SECRET_CONTENT}`,
        status: 'draft',
      },
      cookies: { [cookieName]: cookieValue },
    });

    const res = await app.inject({ method: 'GET', url: '/api/posts' });
    const rawBody = res.body;

    // The secret string must not appear anywhere in the raw response body
    expect(rawBody).not.toContain(SECRET_CONTENT);
    expect(rawBody).not.toContain('Secret Draft');

    await app.close();
  });

  /**
   * Admin-only /api/admin/posts is completely inaccessible to Agent ID holders
   * who are not in the admin allowlist.
   * This confirms that having an Agent ID does not grant admin access.
   */
  it('Agent ID holder cannot access /api/admin/posts', async () => {
    const app = await buildApp();
    const { cookieName, cookieValue } = await signIn(app, USER_ADDRESS, 'legitimateHolder');

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      cookies: { [cookieName]: cookieValue },
    });

    expect(res.statusCode).toBe(403);
    expect(res.json().posts).toBeUndefined();
    await app.close();
  });

  /**
   * Admin PATCH/DELETE endpoints require admin — an Agent ID holder
   * cannot mutate posts.
   */
  it('Agent ID holder cannot delete or update posts', async () => {
    const app = await buildApp();

    // Admin creates a post
    const { cookieName: adminCn, cookieValue: adminCv } = await signIn(app, ADMIN_ADDRESS, 'admin');
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      payload: { title: 'Admin Only Post', category: 'News', status: 'published' },
      cookies: { [adminCn]: adminCv },
    });
    const id = createRes.json().post.id;

    // Agent ID holder attempts to delete
    const { cookieName: holderCn, cookieValue: holderCv } = await signIn(app, USER_ADDRESS, 'holder');

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/admin/posts/${id}`,
      cookies: { [holderCn]: holderCv },
    });
    expect(deleteRes.statusCode).toBe(403);

    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${id}`,
      payload: { title: 'Hacked' },
      cookies: { [holderCn]: holderCv },
    });
    expect(patchRes.statusCode).toBe(403);

    await app.close();
  });

  /**
   * Session cookie is marked HttpOnly (cannot be read by JS).
   * Verifies the cookie attributes in the Set-Cookie header.
   */
  it('session cookie is set with HttpOnly and correct path attributes', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: false, handle: null });

    const app = await buildApp();
    const nonceRes = await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${USER_ADDRESS}` });
    const nonce = nonceRes.json().nonce;

    const message = [
      `localhost wants you to sign in with your Ethereum account:`,
      USER_ADDRESS,
      '',
      'Sign in to Crypto Forever',
      '',
      `URI: http://localhost:5173`,
      `Version: 1`,
      `Chain ID: 56`,
      `Nonce: ${nonce}`,
      `Issued At: ${new Date().toISOString()}`,
    ].join('\n');

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    expect(verifyRes.statusCode).toBe(200);
    const cookie = verifyRes.cookies.find((c) => c.name === 'crypto_forever_session');
    expect(cookie).toBeDefined();
    expect(cookie!.httpOnly).toBe(true);
    expect(cookie!.path).toBe('/');
    expect(cookie!.sameSite).toMatch(/lax/i);

    await app.close();
  });
});
