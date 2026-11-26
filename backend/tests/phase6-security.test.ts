/**
 * tests/phase6-security.test.ts
 *
 * Phase 6 Security, Cookie Signing, Schema Migration & Seed Idempotency Tests.
 *
 * Covers:
 *  1. Signed session cookies — valid signed cookie accepted
 *  2. Unsigned raw session ID (even if valid in DB) rejected with 401
 *  3. Tampered signature on a valid session cookie rejected with 401
 *  4. COOKIE_SECRET required in production (NODE_ENV=production fails closed if missing/short)
 *  5. Safe schema migration — adds uncertainty_label to a legacy research table without data loss
 *  6. seedResearchIfEmpty — idempotent and never overwrites user-created content
 *  7. agentIdVerifier RPC error logging — never leaks RPC URLs or API keys
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { authRoutes } from '../src/routes/auth.js';
import { loadEnv, _resetConfigForTest } from '../src/config/env.js';
import { createTables, seedResearchIfEmpty } from '../src/db/schema.js';
import {
  verifyAgentId,
  _setClientForTest,
  clearCache,
} from '../src/services/agentIdVerifier.js';

vi.mock('viem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('viem')>();
  return { ...actual, verifyMessage: vi.fn() };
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

const TEST_ADDRESS = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';
// 64-character test secret (matches the raised production minimum)
const TEST_SECRET = 'a'.repeat(32) + 'b'.repeat(32); // 64 chars — meets production requirement
const SECRET_32_CHARS = 'test-cookie-secret-minimum-32-ch'; // exactly 32 chars — below new minimum

async function buildSignedApp() {
  const app = Fastify({ logger: false });
  await app.register(fastifyCookie, { secret: TEST_SECRET });
  await app.register(authRoutes);
  return app;
}

describe('Phase 6 — Cookie Signing & Env Security', () => {
  beforeEach(() => {
    _inMemoryDb?.close();
    _inMemoryDb = null;
    _resetConfigForTest();
    process.env['NODE_ENV'] = 'test';
    process.env['SIWE_DOMAIN'] = 'localhost';
    process.env['SIWE_URI'] = 'http://localhost:5173';
    process.env['SIWE_CHAIN_ID'] = '56';
    process.env['COOKIE_SECRET'] = TEST_SECRET;
    process.env['COOKIE_SECURE'] = 'false';
  });

  afterEach(() => {
    vi.clearAllMocks();
    process.env['NODE_ENV'] = 'test';
    delete process.env['COOKIE_SECRET'];
  });

  it('rejects an unsigned raw session ID even when that session exists in SQLite', async () => {
    const app = await buildSignedApp();
    const { verifyMessage } = await import('viem');
    vi.mocked(verifyMessage).mockResolvedValue(true);

    // Manually sign in using a mocked agentIdVerifier? authRoutes calls real verifyAgentId unless mocked,
    // so let's inject a mock viem client for agentIdVerifier so no network call is made.
    _setClientForTest({
      readContract: vi.fn().mockResolvedValue(0n),
    } as never);

    const nonceRes = await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${TEST_ADDRESS}` });
    const nonce = (nonceRes.json() as { nonce: string }).nonce;
    const message = [
      'localhost wants you to sign in with your Ethereum account:',
      TEST_ADDRESS,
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
    expect(verifyRes.statusCode).toBe(200);

    const signedCookie = verifyRes.cookies[0]!;
    expect(signedCookie.value).toContain('.'); // fastify/cookie signed format: "<id>.<hmac>"

    // Valid signed cookie works
    const okRes = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie: `${signedCookie.name}=${signedCookie.value}` },
    });
    expect(okRes.statusCode).toBe(200);

    // Strip signature (send raw session ID that exists in DB) → must be rejected
    const rawSessionId = signedCookie.value.split('.')[0]!;
    const unsignedRes = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie: `${signedCookie.name}=${rawSessionId}` },
    });
    expect(unsignedRes.statusCode).toBe(401);

    // Tamper with signature → must be rejected
    const tamperedCookie = `${signedCookie.value.slice(0, -4)}AAAA`;
    const tamperedRes = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie: `${signedCookie.name}=${tamperedCookie}` },
    });
    expect(tamperedRes.statusCode).toBe(401);
  });

  it('requires COOKIE_SECRET >= 64 chars in production (fails closed)', () => {
    // Case 1: missing secret → must throw
    _resetConfigForTest();
    process.env['NODE_ENV'] = 'production';
    process.env['COOKIE_SECURE'] = 'true';
    process.env['COOKIE_SECRET'] = ''; // explicitly empty (simulate missing)
    expect(() => loadEnv()).toThrow(/COOKIE_SECRET/);

    // Case 2: 32-char secret (below new 64-char minimum) → must throw
    _resetConfigForTest();
    process.env['NODE_ENV'] = 'production';
    process.env['COOKIE_SECURE'] = 'true';
    process.env['COOKIE_SECRET'] = SECRET_32_CHARS;
    expect(SECRET_32_CHARS.length).toBe(32);
    expect(() => loadEnv()).toThrow(/COOKIE_SECRET/);

    // Case 3: 64-char secret (meets new minimum) → must succeed
    _resetConfigForTest();
    process.env['NODE_ENV'] = 'production';
    process.env['COOKIE_SECURE'] = 'true';
    process.env['COOKIE_SECRET'] = TEST_SECRET;
    expect(TEST_SECRET.length).toBe(64);
    const cfg = loadEnv();
    expect(cfg.COOKIE_SECRET).toBe(TEST_SECRET);
  });
});

describe('Phase 6 — Schema Migration & Seed Idempotency', () => {
  it('safely adds uncertainty_label to a legacy research table without losing existing rows', () => {
    const db = new DatabaseSync(':memory:');
    // Simulate Phase 5 P3 research table without uncertainty_label
    db.exec(`
      CREATE TABLE research (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        slug          TEXT    NOT NULL UNIQUE,
        title         TEXT    NOT NULL,
        project_name  TEXT    NOT NULL,
        overview      TEXT    NOT NULL,
        utility       TEXT,
        token_info    TEXT,
        ecosystem     TEXT,
        risks         TEXT    NOT NULL,
        source_links  TEXT,
        last_updated  TEXT    NOT NULL,
        status        TEXT    NOT NULL DEFAULT 'draft',
        created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
        updated_at    INTEGER NOT NULL DEFAULT (unixepoch())
      );
      INSERT INTO research (slug, title, project_name, overview, risks, last_updated, status)
      VALUES ('legacy-entry', 'Legacy Title', 'Legacy Project', 'Legacy overview', 'Legacy risks', '2026-11-20', 'published');
    `);

    // Run createTables which includes migrateResearchSchema & seedResearchIfEmpty
    createTables(db);

    const row = db
      .prepare(`SELECT slug, uncertainty_label FROM research WHERE slug = 'legacy-entry'`)
      .get() as { slug: string; uncertainty_label: string } | undefined;

    expect(row).toBeDefined();
    expect(row!.uncertainty_label).toBe('Unknown');

    // Existing user-created row prevented sample seed from overwriting
    const all = db.prepare(`SELECT slug FROM research`).all() as { slug: string }[];
    expect(all.map((r) => r.slug)).toEqual(['legacy-entry']);
    db.close();
  });

  it('seedResearchIfEmpty is idempotent and does not duplicate on repeated calls', () => {
    const db = new DatabaseSync(':memory:');
    createTables(db);
    seedResearchIfEmpty(db);
    seedResearchIfEmpty(db);

    const rows = db.prepare(`SELECT slug, title FROM research`).all() as { slug: string; title: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.title).toContain('[Sample]');
    db.close();
  });
});

describe('Phase 6 — Sanitized RPC Error Logging', () => {
  it('never logs private RPC URLs or API keys when verifyAgentId fails', async () => {
    clearCache();
    const secretRpcError = new Error('HTTP request failed: https://private-rpc.example.com/v1/SECRET_KEY_12345');
    _setClientForTest({
      readContract: vi.fn().mockRejectedValue(secretRpcError),
    } as never);

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(verifyAgentId(TEST_ADDRESS as `0x${string}`)).rejects.toThrow();

    const loggedText = consoleSpy.mock.calls.flat().map(String).join(' ');
    expect(loggedText).not.toContain('SECRET_KEY_12345');
    expect(loggedText).not.toContain('private-rpc.example.com');
    consoleSpy.mockRestore();
  });
});
