/**
 * tests/phase4-agentid.test.ts
 *
 * P4 — Agent ID Member Profile & Verified Badge
 *
 * Verifies the backend security invariants that underpin the MemberBadge
 * component and the overall Agent ID verification flow. No new routes were
 * added in P4 (backend is audit-only). These tests document and enforce the
 * existing behaviour.
 *
 * Tests:
 *  1. GET /api/auth/session — 401 for unauthenticated request
 *  2. GET /api/auth/session — returns agentIdHandle for verified member
 *  3. GET /api/auth/session — agentIdHandle is null for non-member wallet
 *  4. SIWE verify — agentIdHandle is null when Agent ID RPC throws (fail-closed)
 *  5. SIWE verify — agentIdHandle is null when verifyAgentId resolves { handle: null }
 *  6. SIWE verify — agentIdRpcWarning present in response when RPC fails
 *  7. Session endpoint — no client-supplied role or agentIdHandle override accepted
 *  8. Account switch — session A's agentIdHandle cannot be read by session B
 *  9. Logout — session is destroyed; subsequent GET /api/auth/session returns 401
 * 10. Admin flag — isAdmin reflects server-side allowlist, not any client-supplied value
 * 11. Admin flag — wallet not in ADMIN_ADDRESSES has isAdmin: false regardless of session
 * 12. requireAuth — missing cookie → 401
 * 13. requireAuth — forged / unknown session ID → 401
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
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

const MEMBER_ADDRESS  = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';
const VISITOR_ADDRESS = '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc';
const ADMIN_ADDRESS   = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const AGENT_HANDLE    = 'alice.bnb';

// ─── Helpers ─────────────────────────────────────────────────────────────────

type FastifyApp = ReturnType<typeof Fastify>;

function buildSiweMessage(opts: {
  domain?: string;
  address?: string;
  chainId?: number;
  nonce: string;
}) {
  const domain  = opts.domain   ?? 'localhost';
  const address = opts.address  ?? MEMBER_ADDRESS;
  const chainId = opts.chainId  ?? 56;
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

/** Fetch a nonce for the given address. */
async function getNonce(app: FastifyApp, address: string): Promise<string> {
  const res = await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${address}` });
  expect(res.statusCode).toBe(200);
  return (res.json() as { nonce: string }).nonce;
}

/**
 * Perform a full SIWE sign-in. The `verifyMessage` and `verifyAgentId` mocks
 * must be configured BEFORE calling this helper.
 *
 * Returns the cookie string to include in subsequent requests.
 */
async function signIn(
  app: FastifyApp,
  address: string = MEMBER_ADDRESS,
): Promise<{ cookie: string; body: Record<string, unknown> }> {
  const { verifyMessage } = await import('viem');
  (verifyMessage as ReturnType<typeof vi.fn>).mockResolvedValueOnce(true);

  const nonce = await getNonce(app, address);
  const message = buildSiweMessage({ address, nonce });
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/verify',
    payload: { message, signature: '0xdeadbeef' },
  });
  expect(res.statusCode, `signIn failed for ${address}: ${res.body}`).toBe(200);

  const c = res.cookies[0];
  if (!c) throw new Error('No session cookie returned from /api/auth/verify');
  return {
    cookie: `${c.name}=${c.value}`,
    body: res.json() as Record<string, unknown>,
  };
}

/** Build the Fastify app with auth routes. */
async function buildApp(): Promise<FastifyApp> {
  const app = Fastify();
  await app.register(fastifyCookie, { secret: 'test-cookie-secret-minimum-32-chars-long!' });
  await app.register(authRoutes);
  return app;
}

// ─── Setup / Teardown ────────────────────────────────────────────────────────

let app: FastifyApp;

beforeEach(async () => {
  _inMemoryDb = null;
  _resetConfigForTest();
  process.env['SIWE_DOMAIN']       = 'localhost';
  process.env['SIWE_URI']          = 'http://localhost:5173';
  process.env['SIWE_CHAIN_ID']     = '56';
  process.env['ADMIN_ADDRESSES']   = ADMIN_ADDRESS;
  clearCache();
  app = await buildApp();
});

afterEach(() => {
  vi.clearAllMocks();
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('P4 — Agent ID Session & Verification', () => {

  // ── 1 ─────────────────────────────────────────────────────────────────────

  it('GET /api/auth/session — 401 without session cookie', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/session' });
    expect(res.statusCode).toBe(401);
  });

  // ── 2 ─────────────────────────────────────────────────────────────────────

  it('GET /api/auth/session — returns agentIdHandle for verified Agent ID member', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    (verifyAgentId as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ handle: AGENT_HANDLE });

    const { cookie } = await signIn(app, MEMBER_ADDRESS);

    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { address: string; agentIdHandle: string | null; isAdmin: boolean };
    expect(body.address).toBe(MEMBER_ADDRESS.toLowerCase());
    expect(body.agentIdHandle).toBe(AGENT_HANDLE);
    expect(body.isAdmin).toBe(false);
    // expiresAt must be present (ISO 8601)
    expect(typeof (res.json() as Record<string, unknown>)['expiresAt']).toBe('string');
  });

  // ── 3 ─────────────────────────────────────────────────────────────────────

  it('GET /api/auth/session — agentIdHandle is null for wallet without Agent ID', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    (verifyAgentId as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ handle: null });

    const { cookie } = await signIn(app, VISITOR_ADDRESS);

    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { agentIdHandle: string | null };
    expect(body.agentIdHandle).toBeNull();
  });

  // ── 4 ─────────────────────────────────────────────────────────────────────

  it('SIWE verify — agentIdHandle is null when Agent ID RPC throws (fail-closed)', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    (verifyAgentId as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('RPC timeout'),
    );

    const { body } = await signIn(app, MEMBER_ADDRESS);

    // Session created, but without Agent ID
    expect(body['agentIdHandle']).toBeNull();
    // Warning must be present and non-null
    expect(typeof body['agentIdRpcWarning']).toBe('string');
    expect((body['agentIdRpcWarning'] as string).length).toBeGreaterThan(0);
  });

  // ── 5 ─────────────────────────────────────────────────────────────────────

  it('SIWE verify — agentIdHandle is null when verifyAgentId resolves { handle: null }', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    (verifyAgentId as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ handle: null });

    const { body } = await signIn(app, VISITOR_ADDRESS);

    expect(body['agentIdHandle']).toBeNull();
    // No warning on a clean null response
    expect(body['agentIdRpcWarning']).toBeNull();
  });

  // ── 6 ─────────────────────────────────────────────────────────────────────

  it('SIWE verify — agentIdRpcWarning is present and descriptive when RPC fails', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    (verifyAgentId as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error('connection refused'),
    );

    const { body } = await signIn(app, MEMBER_ADDRESS);

    const warning = body['agentIdRpcWarning'] as string;
    expect(warning).toContain('unavailable');
  });

  // ── 7 ─────────────────────────────────────────────────────────────────────

  it('Session endpoint — client-supplied agentIdHandle in request body is ignored', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    (verifyAgentId as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ handle: null });

    const { cookie } = await signIn(app, VISITOR_ADDRESS);

    // Attempt to inject a fake agentIdHandle via query string (GET doesn't take a body,
    // so we confirm the session route has no such parameter at all).
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/session?agentIdHandle=hacker.bnb',
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { agentIdHandle: string | null };
    // Must still be null — not the injected value
    expect(body.agentIdHandle).toBeNull();
  });

  // ── 8 ─────────────────────────────────────────────────────────────────────

  it('Account switch — session A agentIdHandle cannot be read by session B', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');

    // Session A: has Agent ID
    (verifyAgentId as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ handle: AGENT_HANDLE });
    const { cookie: cookieA } = await signIn(app, MEMBER_ADDRESS);

    // Session B: no Agent ID
    (verifyAgentId as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ handle: null });
    const { cookie: cookieB } = await signIn(app, VISITOR_ADDRESS);

    // Session B sees its own agentIdHandle (null)
    const resB = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie: cookieB },
    });
    expect((resB.json() as { agentIdHandle: string | null }).agentIdHandle).toBeNull();

    // Session A cookie still returns its own data (not B's)
    const resA = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie: cookieA },
    });
    expect((resA.json() as { agentIdHandle: string | null }).agentIdHandle).toBe(AGENT_HANDLE);
  });

  // ── 9 ─────────────────────────────────────────────────────────────────────

  it('Logout — session destroyed; GET /api/auth/session subsequently returns 401', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    (verifyAgentId as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ handle: AGENT_HANDLE });

    const { cookie } = await signIn(app, MEMBER_ADDRESS);

    // Confirm session is active
    const before = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie },
    });
    expect(before.statusCode).toBe(200);

    // Logout
    const logout = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie },
    });
    expect(logout.statusCode).toBe(200);

    // Session must now be invalid
    const after = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie },
    });
    expect(after.statusCode).toBe(401);
  });

  // ── 10 ────────────────────────────────────────────────────────────────────

  it('Admin flag — isAdmin is true for ADMIN_ADDRESSES allowlist wallet', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    (verifyAgentId as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ handle: null });

    const { body } = await signIn(app, ADMIN_ADDRESS);
    expect(body['isAdmin']).toBe(true);
  });

  // ── 11 ────────────────────────────────────────────────────────────────────

  it('Admin flag — isAdmin is false for wallet not in ADMIN_ADDRESSES', async () => {
    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    (verifyAgentId as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ handle: AGENT_HANDLE });

    const { body } = await signIn(app, MEMBER_ADDRESS);
    expect(body['isAdmin']).toBe(false);
  });

  // ── 12 ────────────────────────────────────────────────────────────────────

  it('requireAuth — missing cookie returns 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/auth/session' });
    expect(res.statusCode).toBe(401);
    const body = res.json() as { error: string };
    expect(body.error).toMatch(/authentication required/i);
  });

  // ── 13 ────────────────────────────────────────────────────────────────────

  it('requireAuth — forged / unknown session ID returns 401', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie: 'crypto_forever_session=totally-made-up-id-00000000' },
    });
    expect(res.statusCode).toBe(401);
  });
});
