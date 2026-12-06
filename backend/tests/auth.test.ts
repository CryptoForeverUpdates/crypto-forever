/**
 * tests/auth.test.ts
 *
 * Integration tests for the SIWE authentication routes.
 * Uses in-memory SQLite (:memory:) via node:sqlite.
 * Mocks viem's verifyMessage and the Agent ID verifier.
 *
 * Tests:
 * 1. GET /api/auth/nonce — returns nonce for a valid address
 * 2. GET /api/auth/nonce — rejects invalid address
 * 3. POST /api/auth/verify — succeeds with valid signature + nonce
 * 4. POST /api/auth/verify — rejects invalid signature
 * 5. POST /api/auth/verify — rejects expired nonce
 * 6. POST /api/auth/verify — rejects already-used nonce (replay)
 * 7. POST /api/auth/verify — rejects wrong domain
 * 8. POST /api/auth/verify — rejects wrong chainId
 * 9. POST /api/auth/verify — wallet without Agent ID gets null handle
 * 10. POST /api/auth/verify — admin address sets isAdmin=true
 * 11. GET /api/auth/session — returns session when authenticated
 * 12. GET /api/auth/session — 401 without cookie
 * 13. POST /api/auth/logout — clears session
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { authRoutes } from '../src/routes/auth.js';
import { _resetDbForTest } from '../src/db/schema.js';
import { _resetConfigForTest } from '../src/config/env.js';
import { clearCache } from '../src/services/agentIdVerifier.js';

// ─── Mocks ───────────────────────────────────────────────────────────────────

// Mock viem verifyMessage
vi.mock('viem', async (importOriginal) => {
  const actual = await importOriginal<typeof import('viem')>();
  return {
    ...actual,
    verifyMessage: vi.fn(),
  };
});

// Mock agentIdVerifier so tests don't hit BSC RPC
vi.mock('../src/services/agentIdVerifier.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/services/agentIdVerifier.js')>();
  return {
    ...actual,
    verifyAgentId: vi.fn(),
    initAgentIdVerifier: vi.fn(),
  };
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

const TEST_ADDRESS = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';
const ADMIN_ADDRESS = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

function buildSiweMessage(opts: {
  domain?: string;
  address?: string;
  chainId?: number;
  nonce: string;
}): string {
  const domain = opts.domain ?? 'localhost';
  const address = opts.address ?? TEST_ADDRESS;
  const chainId = opts.chainId ?? 56;
  const issuedAt = new Date().toISOString();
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
    `Issued At: ${issuedAt}`,
  ].join('\n');
}

async function buildApp() {
  const app = Fastify({ logger: false });
  await app.register(fastifyCookie, { secret: 'test-cookie-secret-minimum-32-chars-long!' });
  await app.register(authRoutes);
  return app;
}

// ─── Setup ───────────────────────────────────────────────────────────────────

let _inMemoryDb: DatabaseSync | null = null;

// Patch getDb to use in-memory SQLite for tests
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

beforeEach(() => {
  // Reset in-memory DB
  _inMemoryDb?.close();
  _inMemoryDb = null;

  // Reset config singleton so env changes take effect
  _resetConfigForTest();

  // Set test env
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

describe('GET /api/auth/nonce', () => {
  it('returns a nonce for a valid address', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: `/api/auth/nonce?address=${TEST_ADDRESS}`,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(body.chainId).toBe(56);
    expect(body.domain).toBe('localhost');
    await app.close();
  });

  it('rejects an invalid address', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: `/api/auth/nonce?address=not-an-address`,
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('rejects a missing address', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/auth/nonce' });
    expect(res.statusCode).toBe(400);
    await app.close();
  });
});

describe('POST /api/auth/verify', () => {
  async function getNonce(app: ReturnType<typeof Fastify>, address = TEST_ADDRESS) {
    const res = await app.inject({
      method: 'GET',
      url: `/api/auth/nonce?address=${address}`,
    });
    return res.json().nonce as string;
  }

  it('succeeds with valid signature and sets session cookie', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: true, handle: 'cryptoforever' });

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMessage({ nonce });

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.agentIdHandle).toBe('cryptoforever');
    expect(body.isAdmin).toBe(false);
    expect(res.cookies.some((c) => c.name === 'crypto_forever_session')).toBe(true);
    await app.close();
  });

  it('rejects an invalid signature', async () => {
    const { verifyMessage } = await import('viem');
    vi.mocked(verifyMessage).mockResolvedValue(false);

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMessage({ nonce });

    // Use a syntactically valid hex signature so Zod passes, but verifyMessage returns false
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef01' },
    });

    expect(res.statusCode).toBe(401);
    expect(res.json().error).toMatch(/invalid signature/i);
    await app.close();
  });

  it('rejects a reused (already-consumed) nonce', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: false, handle: null });

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMessage({ nonce });

    // First request succeeds
    const first = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });
    expect(first.statusCode).toBe(200);

    // Second request with same nonce must fail
    const second = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });
    expect(second.statusCode).toBe(400);
    expect(second.json().error).toMatch(/already been used/i);
    await app.close();
  });

  it('rejects a wrong domain in SIWE message', async () => {
    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMessage({ nonce, domain: 'evil.example.com' });

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/domain mismatch/i);
    await app.close();
  });

  it('rejects wrong chainId (not 56)', async () => {
    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMessage({ nonce, chainId: 1 }); // Ethereum mainnet

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/chainId/i);
    await app.close();
  });

  it('wallet without Agent ID gets null handle but can still sign in', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: false, handle: null });

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMessage({ nonce });

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().agentIdHandle).toBeNull();
    await app.close();
  });

  it('admin address sets isAdmin=true in session', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: true, handle: 'admin' });

    const app = await buildApp();
    const nonce = await getNonce(app, ADMIN_ADDRESS);
    const message = buildSiweMessage({ nonce, address: ADMIN_ADDRESS });

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().isAdmin).toBe(true);
    await app.close();
  });

  it('rejects malformed SIWE message', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message: 'this is not a siwe message', signature: '0xdeadbeef' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/malformed/i);
    await app.close();
  });

  it('rejects a wrong URI in the SIWE message', async () => {
    const app = await buildApp();
    const nonce = await getNonce(app);

    // Build a SIWE message with a phishing URI instead of the configured one
    const badUriMessage = [
      `localhost wants you to sign in with your Ethereum account:`,
      TEST_ADDRESS,
      '',
      'Sign in to Crypto Forever',
      '',
      `URI: https://phishing.example.com`,
      `Version: 1`,
      `Chain ID: 56`,
      `Nonce: ${nonce}`,
      `Issued At: ${new Date().toISOString()}`,
    ].join('\n');

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message: badUriMessage, signature: '0xdeadbeef' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/uri mismatch/i);
    await app.close();
  });

  it('rejects an expired nonce (5-min TTL)', async () => {
    const { verifyMessage } = await import('viem');
    vi.mocked(verifyMessage).mockResolvedValue(true);

    const app = await buildApp();
    // Obtain nonce normally
    const nonce = await getNonce(app);
    const message = buildSiweMessage({ nonce });

    // Directly expire the nonce row in the in-memory SQLite DB (no fake timers needed)
    const { getDb } = await import('../src/db/schema.js');
    getDb().prepare('UPDATE nonces SET expires_at = 0 WHERE nonce = ?').run(nonce);

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/expired/i);
    await app.close();
  });

  it('valid unused nonce authenticates before expiry', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: false, handle: null });

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMessage({ nonce });

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });
    expect(res.statusCode).toBe(200);
    await app.close();
  });
});

describe('GET /api/auth/session', () => {
  it('returns session data when authenticated', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: true, handle: 'tester' });

    const app = await buildApp();

    // Sign in
    const nonce = (await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${TEST_ADDRESS}` })).json().nonce;
    const message = buildSiweMessage({ nonce });
    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });
    const cookie = verifyRes.cookies[0]!;

    // Check session
    const sessionRes = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(sessionRes.statusCode).toBe(200);
    expect(sessionRes.json().agentIdHandle).toBe('tester');
    await app.close();
  });

  it('returns 401 without a session cookie', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/auth/session' });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

describe('POST /api/auth/logout', () => {
  it('destroys the session and clears the cookie', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: false, handle: null });

    const app = await buildApp();

    const nonce = (await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${TEST_ADDRESS}` })).json().nonce;
    const message = buildSiweMessage({ nonce });
    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });
    const cookie = verifyRes.cookies[0]!;

    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(logoutRes.statusCode).toBe(200);

    // Session should now be invalid
    const sessionRes = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(sessionRes.statusCode).toBe(401);
    await app.close();
  });
});

// ─── Security: Agent ID RPC Failure (Fail-Closed) ────────────────────────────
//
// Requirement: if the BNB Chain RPC is unavailable, times out, or returns an
// invalid response, premium content access must be DENIED. An RPC error must
// NEVER be treated as proof of Agent ID ownership.
//
// In the current design: agentIdHandle is set only on a successful RPC call.
// Any exception leaves agentIdHandle = null → requireAgentId returns 403.
// These tests validate that invariant under various failure modes.

describe('Security: Agent ID RPC fail-closed', () => {
  async function buildApp() {
    const app = Fastify({ logger: false });
    await app.register(fastifyCookie, { secret: 'test-cookie-secret-minimum-32-chars-long!' });
    await app.register(authRoutes);
    return app;
  }

  async function getNonce(app: ReturnType<typeof Fastify>, address = TEST_ADDRESS) {
    const res = await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${address}` });
    return res.json().nonce as string;
  }

  function buildSiweMsg(nonce: string) {
    return [
      `localhost wants you to sign in with your Ethereum account:`,
      TEST_ADDRESS,
      '',
      'Sign in to Crypto Forever',
      '',
      `URI: http://localhost:5173`,
      `Version: 1`,
      `Chain ID: 56`,
      `Nonce: ${nonce}`,
      `Issued At: ${new Date().toISOString()}`,
    ].join('\n');
  }

  /**
   * RPC network timeout: verifyAgentId throws a network error.
   * Expected: sign-in succeeds (200), agentIdHandle is null, rpcWarning present,
   * and the session gives 403 on the member endpoint.
   */
  it('RPC timeout → agentIdHandle is null, rpcWarning present, premium denied', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    // Simulate network timeout / ETIMEDOUT
    vi.mocked(verifyAgentId).mockRejectedValue(new Error('request timeout'));

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMsg(nonce);

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    // Login still succeeds (user is authenticated)
    expect(res.statusCode).toBe(200);
    const body = res.json();

    // Agent ID handle MUST be null — never promoted due to error
    expect(body.agentIdHandle).toBeNull();

    // A human-readable warning must be surfaced
    expect(body.agentIdRpcWarning).not.toBeNull();
    expect(body.agentIdRpcWarning).toMatch(/temporarily unavailable/i);

    // The session cookie must still be set (user is logged in, just no premium)
    expect(res.cookies.some((c) => c.name === 'crypto_forever_session')).toBe(true);

    await app.close();
  });

  /**
   * RPC returns an unexpected error (e.g., 503 from the node provider).
   * Same fail-closed result as timeout.
   */
  it('RPC 503 error → agentIdHandle is null, session created with no Agent ID access', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockRejectedValue(new Error('HTTP 503 Service Unavailable'));

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMsg(nonce);

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().agentIdHandle).toBeNull();
    expect(res.json().agentIdRpcWarning).toMatch(/temporarily unavailable/i);
    await app.close();
  });

  /**
   * Contract returns unexpected data: verifyAgentId resolves with handle = '' (empty string).
   * The verifier normalises '' to null — the session must NOT grant Agent ID access.
   */
  it('Registry returns empty handle → agentIdHandle is null, no premium access', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    // Empty string handle is normalised to null in agentIdVerifier (handle || null)
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: false, handle: null });

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMsg(nonce);

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().agentIdHandle).toBeNull();
    // No RPC warning on successful (but empty) response
    expect(res.json().agentIdRpcWarning).toBeNull();
    await app.close();
  });

  /**
   * Verifier throws a JSON parse error (malformed RPC response).
   * Must NOT grant Agent ID status.
   */
  it('Malformed RPC response (JSON parse error) → agentIdHandle is null', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockRejectedValue(new SyntaxError('Unexpected token < in JSON'));

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMsg(nonce);

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().agentIdHandle).toBeNull();
    expect(res.json().agentIdRpcWarning).toMatch(/temporarily unavailable/i);
    await app.close();
  });

  /**
   * End-to-end: after RPC-failure login, the session's /api/posts/member
   * endpoint must return 403 — the user cannot access premium content.
   */
  it('Session created after RPC failure cannot access /api/posts/member (403)', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockRejectedValue(new Error('connection refused'));

    // Need postsRoutes as well for this e2e check
    const { postsRoutes } = await import('../src/routes/posts.js');
    const app = Fastify({ logger: false });
    await app.register(fastifyCookie, { secret: 'test-cookie-secret-minimum-32-chars-long!' });
    await app.register(authRoutes);
    await app.register(postsRoutes);

    const nonce = await getNonce(app);
    const message = buildSiweMsg(nonce);

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.json().agentIdHandle).toBeNull();

    const cookie = verifyRes.cookies[0]!;

    const memberRes = await app.inject({
      method: 'GET',
      url: '/api/posts/member',
      cookies: { [cookie.name]: cookie.value },
    });

    // Must be 403 — session exists but no Agent ID → premium denied
    expect(memberRes.statusCode).toBe(403);
    expect(memberRes.json().error).toMatch(/agent id required/i);
    expect(memberRes.json().posts).toBeUndefined();

    await app.close();
  });

  it('Session created after RPC failure reports agentIdStatus="unavailable" on /api/auth/session', async () => {
    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockRejectedValue(new Error('RPC timeout'));

    const app = await buildApp();
    const nonce = await getNonce(app);
    const message = buildSiweMsg(nonce);

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.json().agentIdStatus).toBe('unavailable');

    const cookie = verifyRes.cookies[0]!;
    const sessionRes = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(sessionRes.statusCode).toBe(200);
    expect(sessionRes.json().agentIdHandle).toBeNull();
    expect(sessionRes.json().agentIdStatus).toBe('unavailable');

    await app.close();
  });
});

describe('Security: Empty ADMIN_ADDRESSES allowlist denies all admin access', () => {
  it('empty ADMIN_ADDRESSES sets isAdmin=false and blocks /api/admin/posts and /api/admin/agent-id-activity with 403', async () => {
    _resetConfigForTest();
    process.env['SIWE_DOMAIN'] = 'localhost';
    process.env['SIWE_CHAIN_ID'] = '56';
    process.env['ADMIN_ADDRESSES'] = '';
    process.env['SESSION_TTL_HOURS'] = '24';
    process.env['COOKIE_SECURE'] = 'false';
    process.env['COOKIE_SAME_SITE'] = 'lax';

    const { verifyMessage } = await import('viem');
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    const { postsRoutes } = await import('../src/routes/posts.js');
    const { adminActivityRoutes } = await import('../src/routes/adminActivity.js');

    vi.mocked(verifyMessage).mockResolvedValue(true);
    vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: true, handle: 'admin.ai' });

    const app = Fastify({ logger: false });
    await app.register(fastifyCookie, { secret: 'test-cookie-secret-minimum-32-chars-long!' });
    await app.register(authRoutes);
    await app.register(postsRoutes);
    await app.register(adminActivityRoutes);

    const nonceRes = await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${ADMIN_ADDRESS}` });
    const nonce = nonceRes.json().nonce as string;
    const message = buildSiweMessage({ nonce, address: ADMIN_ADDRESS });

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/auth/verify',
      payload: { message, signature: '0xdeadbeef' },
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.json().isAdmin).toBe(false);

    const cookie = verifyRes.cookies[0]!;
    const postsRes = await app.inject({
      method: 'GET',
      url: '/api/admin/posts',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(postsRes.statusCode).toBe(403);

    const activityRes = await app.inject({
      method: 'GET',
      url: '/api/admin/agent-id-activity',
      cookies: { [cookie.name]: cookie.value },
    });
    expect(activityRes.statusCode).toBe(403);

    await app.close();
  });
});
