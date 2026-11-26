/**
 * tests/cors.test.ts
 *
 * Security tests for CORS origin enforcement.
 *
 * Tests:
 * 1. Allowed origin receives Access-Control-Allow-Origin header
 * 2. Disallowed origin is rejected (no ACAO header)
 * 3. Null/absent Origin header does NOT receive ACAO header
 *    (browser null-origin is not granted CORS access)
 * 4. Preflight (OPTIONS) for allowed origin succeeds
 * 5. Preflight (OPTIONS) for disallowed origin has no ACAO header
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyRateLimit from '@fastify/rate-limit';
import { authRoutes } from '../src/routes/auth.js';
import { postsRoutes } from '../src/routes/posts.js';
import { _resetConfigForTest } from '../src/config/env.js';

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('viem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('viem')>();
  return { ...actual, verifyMessage: vi.fn() };
});

vi.mock('../src/services/agentIdVerifier.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/agentIdVerifier.js')>();
  return { ...actual, verifyAgentId: vi.fn(), initAgentIdVerifier: vi.fn() };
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

const ALLOWED_ORIGIN = 'http://localhost:5173';
const DISALLOWED_ORIGIN = 'https://evil.example.com';

/**
 * Build a Fastify app that replicates the EXACT CORS config from src/index.ts.
 * We import loadEnv() with CORS_ORIGINS set to our test origin.
 */
async function buildCorsApp() {
  const { loadEnv } = await import('../src/config/env.js');
  const cfg = loadEnv();

  const app = Fastify({ logger: false });

  await app.register(fastifyCors, {
    origin: (origin: string | undefined, cb: (err: Error | null, allow: boolean) => void) => {
      if (!origin) {
        // No Origin → server-to-server; no CORS headers, request still served
        cb(null, false);
      } else if (cfg.CORS_ORIGINS.includes(origin)) {
        cb(null, true);
      } else {
        cb(new Error(`CORS: origin '${origin}' not allowed`), false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(fastifyCookie, { secret: 'test-cookie-secret-minimum-32-chars-long!' });
  // Minimal rate limit so the app registers correctly
  await app.register(fastifyRateLimit, { global: true, max: 1000, timeWindow: '1 minute' });
  await app.register(authRoutes);
  await app.register(postsRoutes);

  return app;
}

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  _inMemoryDb?.close();
  _inMemoryDb = null;
  _resetConfigForTest();

  process.env['SIWE_DOMAIN'] = 'localhost';
  process.env['SIWE_CHAIN_ID'] = '56';
  process.env['ADMIN_ADDRESSES'] = '';
  process.env['SESSION_TTL_HOURS'] = '24';
  process.env['COOKIE_SECURE'] = 'false';
  process.env['COOKIE_SAME_SITE'] = 'lax';
  process.env['CORS_ORIGINS'] = ALLOWED_ORIGIN;
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('CORS origin enforcement', () => {
  it('allowed origin receives Access-Control-Allow-Origin header', async () => {
    const app = await buildCorsApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/posts',
      headers: { origin: ALLOWED_ORIGIN },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    await app.close();
  });

  it('disallowed origin does not receive ACAO header and request is not explicitly allowed', async () => {
    const app = await buildCorsApp();

    const res = await app.inject({
      method: 'GET',
      url: '/api/posts',
      headers: { origin: DISALLOWED_ORIGIN },
    });

    // @fastify/cors does not block the request at the HTTP level for a non-preflight —
    // it simply does not set the ACAO header, which causes the browser to block it.
    // The important check is: ACAO header must NOT be the disallowed origin.
    expect(res.headers['access-control-allow-origin']).not.toBe(DISALLOWED_ORIGIN);
    expect(res.headers['access-control-allow-origin']).not.toBe('*');
    await app.close();
  });

  it('null/absent Origin does NOT receive Access-Control-Allow-Origin header', async () => {
    const app = await buildCorsApp();

    // No origin header — simulates server-to-server or null-origin browser request
    const res = await app.inject({
      method: 'GET',
      url: '/api/posts',
      // No origin header
    });

    expect(res.statusCode).toBe(200);
    // MUST NOT grant CORS access to null-origin
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    await app.close();
  });

  it('null Origin string in header does NOT receive ACAO header', async () => {
    const app = await buildCorsApp();

    // Browsers set Origin: null for sandboxed iframes / data: URLs / file: URLs
    const res = await app.inject({
      method: 'GET',
      url: '/api/posts',
      headers: { origin: 'null' },
    });

    // 'null' as a string is not in CORS_ORIGINS → must not be allowed
    expect(res.headers['access-control-allow-origin']).not.toBe('null');
    expect(res.headers['access-control-allow-origin']).not.toBe('*');
    await app.close();
  });

  it('preflight OPTIONS for allowed origin succeeds with correct headers', async () => {
    const app = await buildCorsApp();

    const res = await app.inject({
      method: 'OPTIONS',
      url: '/api/auth/nonce',
      headers: {
        origin: ALLOWED_ORIGIN,
        'access-control-request-method': 'GET',
      },
    });

    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    await app.close();
  });

  it('preflight OPTIONS for disallowed origin does not grant CORS access', async () => {
    const app = await buildCorsApp();

    const res = await app.inject({
      method: 'OPTIONS',
      url: '/api/auth/nonce',
      headers: {
        origin: DISALLOWED_ORIGIN,
        'access-control-request-method': 'GET',
      },
    });

    expect(res.headers['access-control-allow-origin']).not.toBe(DISALLOWED_ORIGIN);
    expect(res.headers['access-control-allow-origin']).not.toBe('*');
    await app.close();
  });
});
