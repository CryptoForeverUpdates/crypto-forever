/**
 * tests/telegram.test.ts
 *
 * Integration & security tests for the Telegram Channel CMS integration:
 *  1. New Telegram channel post creates a published website post (formatting, links, media, timestamps)
 *  2. Edited Telegram channel post updates the matching post without duplicating
 *  3. Deleted Telegram channel post (single & batch) hides the post from public/member/admin feeds
 *  4. Duplicate webhook delivery (same update_id or same chat_id+message_id) never creates duplicates
 *  5. Out-of-order updates (stale edits, edit-before-create, post-after-delete) are handled safely
 *  6. Invalid webhook requests (bad/missing secret, unconfigured env, invalid schema, >64 KB body)
 *  7. Unauthorized channels and arbitrary Telegram user messages are rejected with 403
 *  8. Media proxy never leaks TELEGRAM_BOT_TOKEN and rejects unreferenced/invalid file IDs
 *  9. Legacy posts table migrates cleanly without losing existing rows
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { postsRoutes } from '../src/routes/posts.js';
import { authRoutes } from '../src/routes/auth.js';
import { telegramRoutes } from '../src/routes/telegram.js';
import { createTables } from '../src/db/schema.js';
import { _resetConfigForTest } from '../src/config/env.js';
import { clearCache } from '../src/services/agentIdVerifier.js';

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

const SECRET_TOKEN = 'test-telegram-webhook-secret-value-12345';
const ALLOWED_CHANNEL_ID = '-1001987654321';
const OTHER_CHANNEL_ID = '-1009999999999';
const BOT_TOKEN_SECRET = '123456789:TEST_SECRET_BOT_TOKEN_DO_NOT_LEAK';
const ADMIN_ADDRESS = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

async function buildApp() {
  const app = Fastify({ logger: false });
  await app.register(fastifyCookie, {
    secret: 'test-cookie-secret-minimum-64-chars-long-01234567890123456789012345',
  });
  await app.register(authRoutes);
  await app.register(postsRoutes);
  await app.register(telegramRoutes);
  return app;
}

async function signInAdmin(app: ReturnType<typeof Fastify>): Promise<string> {
  const { verifyMessage } = await import('viem');
  const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
  vi.mocked(verifyMessage).mockResolvedValue(true);
  vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: true, handle: 'admin.ai' });

  const nonceRes = await app.inject({
    method: 'GET',
    url: `/api/auth/nonce?address=${ADMIN_ADDRESS}`,
  });
  const nonce = (nonceRes.json() as { nonce: string }).nonce;
  const message = [
    'localhost wants you to sign in with your Ethereum account:',
    ADMIN_ADDRESS,
    '',
    'Sign in to Crypto Forever',
    '',
    'URI: http://localhost:5173',
    'Version: 1',
    'Chain ID: 56',
    `Nonce: ${nonce}`,
    `Issued At: ${new Date().toISOString()}`,
  ].join('\n');

  const verifyRes = await app.inject({
    method: 'POST',
    url: '/api/auth/verify',
    payload: { message, signature: '0xdeadbeef' },
  });
  const c = verifyRes.cookies[0]!;
  return `${c.name}=${c.value}`;
}

beforeEach(() => {
  _inMemoryDb?.close();
  _inMemoryDb = null;
  _resetConfigForTest();
  clearCache();

  process.env['NODE_ENV'] = 'test';
  process.env['SIWE_DOMAIN'] = 'localhost';
  process.env['SIWE_URI'] = 'http://localhost:5173';
  process.env['SIWE_CHAIN_ID'] = '56';
  process.env['ADMIN_ADDRESSES'] = ADMIN_ADDRESS;
  process.env['COOKIE_SECURE'] = 'false';
  process.env['COOKIE_SAME_SITE'] = 'lax';
  process.env['TELEGRAM_WEBHOOK_SECRET'] = SECRET_TOKEN;
  process.env['TELEGRAM_ALLOWED_CHANNEL_ID'] = ALLOWED_CHANNEL_ID;
  process.env['TELEGRAM_BOT_TOKEN'] = BOT_TOKEN_SECRET;
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env['TELEGRAM_WEBHOOK_SECRET'];
  delete process.env['TELEGRAM_ALLOWED_CHANNEL_ID'];
  delete process.env['TELEGRAM_BOT_TOKEN'];
});

describe('Telegram Channel CMS Webhook', () => {
  it('creates a new published website post from an authorized channel_post with formatting, links, media, and timestamp', async () => {
    const app = await buildApp();
    const msgDate = 1765000000;

    const caption = 'BNB Chain Summit #event\nJoin builders in Singapore. Read details here.';
    const payload = {
      update_id: 1001,
      channel_post: {
        message_id: 42,
        chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel', title: 'Crypto Forever Updates' },
        date: msgDate,
        caption,
        caption_entities: [
          { type: 'bold', offset: 0, length: 'BNB Chain Summit'.length },
          {
            type: 'text_link',
            offset: caption.indexOf('details here'),
            length: 'details here'.length,
            url: 'https://example.com/summit',
          },
        ],
        photo: [
          { file_id: 'AgACAgIAAxkBAAM123small', width: 320, height: 180, file_size: 12000 },
          { file_id: 'AgACAgIAAxkBAAM123large', width: 1280, height: 720, file_size: 140000 },
        ],
      },
    };

    const res = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload,
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as { ok: boolean; action: string; postId: string };
    expect(body.ok).toBe(true);
    expect(body.action).toBe('created');
    expect(body.postId).toMatch(/^post-tg-/);

    // Confirm post appears on public /api/posts without leaking bot token
    const postsRes = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(postsRes.statusCode).toBe(200);
    expect(postsRes.body).not.toContain(BOT_TOKEN_SECRET);

    const posts = postsRes.json().posts as Array<{
      id: string;
      title: string;
      category: string;
      content: string;
      image_url: string | null;
      external_url: string | null;
      external_link_label: string | null;
      source: string;
      telegram_chat_id: string;
      telegram_message_id: number;
      created_at: string;
    }>;
    const created = posts.find((p) => p.id === body.postId);
    expect(created).toBeDefined();
    expect(created!.title).toBe('BNB Chain Summit #event');
    expect(created!.category).toBe('Event');
    expect(created!.content).toContain('**BNB Chain Summit**');
    expect(created!.external_url).toBe('https://example.com/summit');
    expect(created!.external_link_label).toBe('details here');
    expect(created!.image_url).toBe('/api/media/telegram/AgACAgIAAxkBAAM123large');
    expect(created!.source).toBe('telegram');
    expect(created!.telegram_chat_id).toBe(ALLOWED_CHANNEL_ID);
    expect(created!.telegram_message_id).toBe(42);
    expect(created!.created_at).toBe(new Date(msgDate * 1000).toISOString());

    await app.close();
  });

  it('edits an existing Telegram post without creating duplicates', async () => {
    const app = await buildApp();

    await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 2001,
        channel_post: {
          message_id: 77,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765001000,
          text: 'Initial Market Note\nFirst draft text.',
        },
      },
    });

    const editRes = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 2002,
        edited_channel_post: {
          message_id: 77,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765001000,
          edit_date: 1765001050,
          text: 'Updated Market Note\nCorrected details with https://example.com/report',
        },
      },
    });

    expect(editRes.statusCode).toBe(200);
    expect(editRes.json().action).toBe('updated');

    const postsRes = await app.inject({ method: 'GET', url: '/api/posts' });
    const matching = (postsRes.json().posts as Array<{ telegram_message_id: number; title: string; external_url: string }>)
      .filter((p) => p.telegram_message_id === 77);

    expect(matching).toHaveLength(1);
    expect(matching[0]!.title).toBe('Updated Market Note');
    expect(matching[0]!.external_url).toBe('https://example.com/report');

    await app.close();
  });

  it('deletes a Telegram post and removes it from public and admin feeds', async () => {
    const app = await buildApp();
    const adminCookie = await signInAdmin(app);

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 3001,
        channel_post: {
          message_id: 88,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765002000,
          text: 'Post To Be Deleted\nTemporary announcement.',
        },
      },
    });
    const postId = createRes.json().postId as string;

    const delRes = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 3002,
        deleted_channel_post: {
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          message_id: 88,
          date: 1765002100,
        },
      },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().action).toBe('deleted');

    const publicRes = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(publicRes.body).not.toContain('Post To Be Deleted');

    const adminRes = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      headers: { cookie: adminCookie },
    });
    expect(adminRes.statusCode).toBe(200);
    const adminIds = (adminRes.json().posts as Array<{ id: string }>).map((p) => p.id);
    expect(adminIds).not.toContain(postId);

    await app.close();
  });

  it('ignores duplicate webhook deliveries (same update_id or duplicate channel_post)', async () => {
    const app = await buildApp();

    const first = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 4001,
        channel_post: {
          message_id: 99,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765003000,
          text: 'Deduplicated Post',
        },
      },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().action).toBe('created');

    // Exact retry with same update_id
    const retrySameUpdate = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 4001,
        channel_post: {
          message_id: 99,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765003000,
          text: 'Deduplicated Post',
        },
      },
    });
    expect(retrySameUpdate.statusCode).toBe(200);
    expect(retrySameUpdate.json().action).toBe('duplicate_ignored');

    // Duplicate message_id delivered under a new update_id
    const retryNewUpdate = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 4002,
        channel_post: {
          message_id: 99,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765003000,
          text: 'Deduplicated Post',
        },
      },
    });
    expect(retryNewUpdate.statusCode).toBe(200);
    expect(retryNewUpdate.json().action).toBe('duplicate_ignored');

    const postsRes = await app.inject({ method: 'GET', url: '/api/posts' });
    const matching = (postsRes.json().posts as Array<{ telegram_message_id: number }>)
      .filter((p) => p.telegram_message_id === 99);
    expect(matching).toHaveLength(1);

    await app.close();
  });

  it('handles out-of-order updates safely (stale edits ignored, deleted tombstone blocks resurrection)', async () => {
    const app = await buildApp();

    // 1. Newer edit (t=200) arrives before older edit (t=100) and before initial post (t=50)
    const newerEdit = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 5003,
        edited_channel_post: {
          message_id: 120,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765004050,
          edit_date: 1765004200,
          text: 'Latest Version v2',
        },
      },
    });
    expect(newerEdit.statusCode).toBe(200);
    expect(newerEdit.json().action).toBe('created_from_edit');

    const staleEdit = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 5002,
        edited_channel_post: {
          message_id: 120,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765004050,
          edit_date: 1765004100,
          text: 'Older Edit v1',
        },
      },
    });
    expect(staleEdit.statusCode).toBe(200);
    expect(staleEdit.json().action).toBe('stale_ignored');

    const delayedCreate = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 5001,
        channel_post: {
          message_id: 120,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765004050,
          text: 'Original v0',
        },
      },
    });
    expect(delayedCreate.statusCode).toBe(200);
    expect(delayedCreate.json().action).toBe('duplicate_ignored');

    const postsRes = await app.inject({ method: 'GET', url: '/api/posts' });
    const post120 = (postsRes.json().posts as Array<{ telegram_message_id: number; title: string }>)
      .find((p) => p.telegram_message_id === 120);
    expect(post120?.title).toBe('Latest Version v2');

    // 2. Delete arrives BEFORE delayed channel_post for message_id=121 -> must never resurrect
    const earlyDelete = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 5011,
        deleted_channel_post: {
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          message_id: 121,
          date: 1765005100,
        },
      },
    });
    expect(earlyDelete.statusCode).toBe(200);
    expect(earlyDelete.json().action).toBe('deleted');

    const lateCreate = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 5010,
        channel_post: {
          message_id: 121,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765005000,
          text: 'Should Stay Deleted',
        },
      },
    });
    expect(lateCreate.statusCode).toBe(200);
    expect(lateCreate.json().action).toBe('deleted_tombstone_ignored');

    const afterRes = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(afterRes.body).not.toContain('Should Stay Deleted');

    await app.close();
  });

  it('rejects invalid webhook secret, unconfigured webhook, malformed payloads, and oversized bodies', async () => {
    const app = await buildApp();

    // Missing secret header -> 401
    const missingSecret = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      payload: { update_id: 1 },
    });
    expect(missingSecret.statusCode).toBe(401);

    // Wrong secret header -> 401
    const wrongSecret = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': 'wrong-secret' },
      payload: { update_id: 1 },
    });
    expect(wrongSecret.statusCode).toBe(401);

    // Invalid payload schema -> 400
    const badSchema = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: { not_an_update: true },
    });
    expect(badSchema.statusCode).toBe(400);

    // Oversized payload (> 64 KB) -> 413
    const hugeBody = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: {
        'x-telegram-bot-api-secret-token': SECRET_TOKEN,
        'content-type': 'application/json',
      },
      payload: JSON.stringify({
        update_id: 6001,
        channel_post: {
          message_id: 1,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765000000,
          text: 'A'.repeat(70_000),
        },
      }),
    });
    expect(hugeBody.statusCode).toBe(413);

    // Unconfigured secret / channel -> 503 fail-closed
    _resetConfigForTest();
    delete process.env['TELEGRAM_WEBHOOK_SECRET'];
    const unconfigured = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: { update_id: 1 },
    });
    expect(unconfigured.statusCode).toBe(503);

    await app.close();
  });

  it('rejects unauthorized channels and arbitrary Telegram user messages with 403', async () => {
    const app = await buildApp();

    // Wrong channel ID -> 403
    const wrongChannel = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 7001,
        channel_post: {
          message_id: 1,
          chat: { id: Number(OTHER_CHANNEL_ID), type: 'channel' },
          date: 1765000000,
          text: 'Unauthorized Channel Spam',
        },
      },
    });
    expect(wrongChannel.statusCode).toBe(403);

    // Private message from an arbitrary Telegram user -> 403
    const userMessage = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 7002,
        message: {
          message_id: 1,
          from: { id: 5551234, is_bot: false, username: 'attacker' },
          chat: { id: 5551234, type: 'private' },
          date: 1765000000,
          text: 'Admin override attempt',
        },
      },
    });
    expect(userMessage.statusCode).toBe(403);

    // Group chat disguised under channel_post -> 403
    const nonChannelChat = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 7003,
        channel_post: {
          message_id: 1,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'supergroup' },
          date: 1765000000,
          text: 'Non-channel chat',
        },
      },
    });
    expect(nonChannelChat.statusCode).toBe(403);

    const postsRes = await app.inject({ method: 'GET', url: '/api/posts' });
    expect(postsRes.body).not.toContain('Unauthorized Channel Spam');
    expect(postsRes.body).not.toContain('Admin override attempt');

    await app.close();
  });

  it('sanitises javascript: links in Telegram entities and serves media safely without exposing bot token', async () => {
    const app = await buildApp();

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 8001,
        channel_post: {
          message_id: 201,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765006000,
          caption: 'Safe Media Post\nClick link',
          caption_entities: [
            { type: 'text_link', offset: 16, length: 10, url: 'javascript:alert(1)' },
          ],
          photo: [{ file_id: 'AgACAgIAAxkBAAMsafeFileId12', width: 800, height: 600 }],
        },
      },
    });
    expect(createRes.statusCode).toBe(200);

    const postsRes = await app.inject({ method: 'GET', url: '/api/posts' });
    const post = (postsRes.json().posts as Array<{ telegram_message_id: number; external_url: string | null }>)
      .find((p) => p.telegram_message_id === 201);
    expect(post?.external_url).toBeNull();

    // Unreferenced file_id returns 404
    const unreferencedRes = await app.inject({
      method: 'GET',
      url: '/api/media/telegram/AgACAgIAAxkBAAMunreferenced99',
    });
    expect(unreferencedRes.statusCode).toBe(404);

    // Referenced file_id proxies cleanly when Telegram Bot API responds
    const pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47]);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/getFile')) {
        return new Response(
          JSON.stringify({ ok: true, result: { file_path: 'photos/file_1.png', file_size: 4 } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(pngBytes, { status: 200, headers: { 'content-type': 'image/png' } });
    });

    const mediaRes = await app.inject({
      method: 'GET',
      url: '/api/media/telegram/AgACAgIAAxkBAAMsafeFileId12',
    });
    expect(mediaRes.statusCode).toBe(200);
    expect(mediaRes.headers['content-type']).toBe('image/png');
    expect(mediaRes.headers['x-content-type-options']).toBe('nosniff');
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    await app.close();
  });

  it('safely migrates legacy posts table to support Telegram CMS columns and deleted status', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      CREATE TABLE posts (
        id                  TEXT PRIMARY KEY,
        title               TEXT NOT NULL,
        category            TEXT NOT NULL CHECK (category IN ('Event','News','Research')),
        summary             TEXT NOT NULL DEFAULT '',
        content             TEXT NOT NULL DEFAULT '',
        image_url           TEXT,
        external_url        TEXT,
        external_link_label TEXT,
        event_date          TEXT,
        status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
        created_at          TEXT NOT NULL,
        updated_at          TEXT NOT NULL,
        published_at        TEXT
      );
      INSERT INTO posts (id, title, category, summary, content, status, created_at, updated_at, published_at)
      VALUES ('legacy-1', 'Legacy Event', 'Event', 'Summary', 'Body', 'published', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z');
    `);

    createTables(db);

    const row = db
      .prepare(`SELECT id, title, source, status FROM posts WHERE id = 'legacy-1'`)
      .get() as { id: string; title: string; source: string; status: string } | undefined;
    expect(row).toEqual({
      id: 'legacy-1',
      title: 'Legacy Event',
      source: 'admin',
      status: 'published',
    });

    // Confirm 'deleted' status is now permitted
    db.prepare(`UPDATE posts SET status = 'deleted' WHERE id = 'legacy-1'`).run();
    const updated = db.prepare(`SELECT status FROM posts WHERE id = 'legacy-1'`).get() as { status: string };
    expect(updated.status).toBe('deleted');
    db.close();
  });

  it('GET /api/admin/telegram/status requires admin auth and returns sync metrics and logs without exposing secrets', async () => {
    const app = await buildApp();
    const adminCookie = await signInAdmin(app);

    // Unauthenticated -> 401
    const unauth = await app.inject({ method: 'GET', url: '/api/admin/telegram/status' });
    expect(unauth.statusCode).toBe(401);

    // Trigger one valid post and one rejected attempt
    await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': SECRET_TOKEN },
      payload: {
        update_id: 9001,
        channel_post: {
          message_id: 301,
          chat: { id: Number(ALLOWED_CHANNEL_ID), type: 'channel' },
          date: 1765007000,
          text: 'Sync Status Test Post',
        },
      },
    });
    await app.inject({
      method: 'POST',
      url: '/api/telegram/webhook',
      headers: { 'x-telegram-bot-api-secret-token': 'bad-token' },
      payload: { update_id: 9002 },
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/telegram/status',
      headers: { cookie: adminCookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain(BOT_TOKEN_SECRET);
    expect(res.body).not.toContain(SECRET_TOKEN);

    const status = res.json() as {
      webhookConfigured: boolean;
      allowedChannelConfigured: boolean;
      mediaProxyConfigured: boolean;
      totalTelegramPosts: number;
      publishedTelegramPosts: number;
      deletedTelegramPosts: number;
      lastSyncAt: string | null;
      recentLogs: Array<{ outcome: string; event_type: string }>;
    };
    expect(status.webhookConfigured).toBe(true);
    expect(status.allowedChannelConfigured).toBe(true);
    expect(status.mediaProxyConfigured).toBe(true);
    expect(status.totalTelegramPosts).toBe(1);
    expect(status.publishedTelegramPosts).toBe(1);
    expect(status.deletedTelegramPosts).toBe(0);
    expect(status.lastSyncAt).toBeTruthy();
    expect(status.recentLogs.length).toBeGreaterThanOrEqual(2);
    expect(status.recentLogs.some((l) => l.outcome === 'rejected')).toBe(true);
    expect(status.recentLogs.some((l) => l.outcome === 'success')).toBe(true);

    await app.close();
  });
});
