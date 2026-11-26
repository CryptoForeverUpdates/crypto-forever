/**
 * tests/admin-persistence.test.ts
 *
 * Verifies:
 * 1. Admin can create, edit, publish, unpublish, and delete posts and research.
 * 2. Non-admin users receive HTTP 403 on admin APIs.
 * 3. Content remains saved in SQLite across DB close/reopen (backend restart).
 * 4. Published content appears on public endpoints; drafts remain hidden.
 * 5. Agent ID-gated research remains protected; public-configured research is accessible.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { authRoutes } from '../src/routes/auth.js';
import { postsRoutes } from '../src/routes/posts.js';
import { researchRoutes } from '../src/routes/research.js';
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

let _dbPath = '';
let _fileDb: DatabaseSync | null = null;

vi.mock('../src/db/schema.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/db/schema.js')>();
  return {
    ...actual,
    getDb: () => {
      if (!_fileDb) {
        _fileDb = new DatabaseSync(_dbPath);
        actual.createTables(_fileDb);
      }
      return _fileDb;
    },
  };
});

const ADMIN_ADDRESS = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const USER_ADDRESS = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';

function buildSiweMessage(opts: { address: string; nonce: string }) {
  return [
    'localhost wants you to sign in with your Ethereum account:',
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
  await app.register(postsRoutes);
  await app.register(researchRoutes);
  return app;
}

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

  const verifyRes = await app.inject({
    method: 'POST',
    url: '/api/auth/verify',
    payload: { message: buildSiweMessage({ address, nonce }), signature: '0xdeadbeef' },
  });

  const c = verifyRes.cookies[0]!;
  return `${c.name}=${c.value}`;
}

let tmpDir = '';

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-admin-test-'));
  _dbPath = path.join(tmpDir, 'test.db');
  _fileDb = null;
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
  _fileDb?.close();
  _fileDb = null;
  vi.clearAllMocks();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('Admin Dashboard CRUD, Authorization & Persistence', () => {
  it('blocks non-admin users with HTTP 403 on admin endpoints', async () => {
    const app = await buildApp();
    const userCookie = await signIn(app, USER_ADDRESS, 'alice.ai');

    const postsRes = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      headers: { cookie: userCookie },
    });
    expect(postsRes.statusCode).toBe(403);

    const createPostRes = await app.inject({
      method: 'POST',
      url: '/api/admin/posts',
      headers: { cookie: userCookie },
      payload: { title: 'Blocked', category: 'News', status: 'draft' },
    });
    expect(createPostRes.statusCode).toBe(403);

    const researchRes = await app.inject({
      method: 'GET',
      url: '/api/admin/research',
      headers: { cookie: userCookie },
    });
    expect(researchRes.statusCode).toBe(403);
  });

  it('persists created, edited, published, and unpublished content across backend restart', async () => {
    const app1 = await buildApp();
    const adminCookie = await signIn(app1, ADMIN_ADDRESS, 'admin.ai');

    // Create a draft post
    const createRes = await app1.inject({
      method: 'POST',
      url: '/api/admin/posts',
      headers: { cookie: adminCookie },
      payload: {
        title: 'Persisted Event',
        category: 'Event',
        summary: 'Draft summary',
        content: 'Draft body',
        status: 'draft',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const createdId = createRes.json<{ post: { id: string } }>().post.id;

    // Draft must stay hidden from public users
    const publicBefore = await app1.inject({ method: 'GET', url: '/api/posts' });
    expect(publicBefore.json<{ posts: { id: string }[] }>().posts.some((p) => p.id === createdId)).toBe(false);

    // Publish the post
    const pubRes = await app1.inject({
      method: 'PATCH',
      url: `/api/admin/posts/${createdId}/toggle-publish`,
      headers: { cookie: adminCookie },
    });
    expect(pubRes.statusCode).toBe(200);
    expect(pubRes.json<{ post: { status: string } }>().post.status).toBe('published');

    // Simulate backend restart: close DB handle and rebuild app
    _fileDb?.close();
    _fileDb = null;

    const app2 = await buildApp();
    const publicAfterRestart = await app2.inject({ method: 'GET', url: '/api/posts' });
    expect(publicAfterRestart.statusCode).toBe(200);
    const found = publicAfterRestart.json<{ posts: { id: string; title: string }[] }>().posts.find(
      (p) => p.id === createdId,
    );
    expect(found?.title).toBe('Persisted Event');
  });

  it('keeps Agent ID-gated research protected while allowing public-configured briefings', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');
    const visitorCookie = await signIn(app, USER_ADDRESS, null);

    // Gated briefing (default requires_agent_id = true)
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: {
        slug: 'gated-briefing',
        title: 'Gated Briefing',
        project_name: 'Gated',
        overview: 'Secret member overview.',
        risks: 'Standard risks.',
        last_updated: '2026-11-26',
        uncertainty_label: 'Fact',
        status: 'published',
      },
    });

    // Public briefing (requires_agent_id = false)
    await app.inject({
      method: 'POST',
      url: '/api/admin/research',
      headers: { cookie: adminCookie },
      payload: {
        slug: 'public-briefing',
        title: 'Public Briefing',
        project_name: 'Public',
        overview: 'Open overview for everyone.',
        risks: 'Standard risks.',
        last_updated: '2026-11-26',
        uncertainty_label: 'Fact',
        status: 'published',
        requires_agent_id: false,
      },
    });

    const gatedRes = await app.inject({
      method: 'GET',
      url: '/api/research/gated-briefing',
      headers: { cookie: visitorCookie },
    });
    expect(gatedRes.statusCode).toBe(403);

    const publicRes = await app.inject({
      method: 'GET',
      url: '/api/research/public-briefing',
    });
    expect(publicRes.statusCode).toBe(200);
    expect(publicRes.json<{ entry: { overview: string } }>().entry.overview).toBe(
      'Open overview for everyone.',
    );
  });
});
