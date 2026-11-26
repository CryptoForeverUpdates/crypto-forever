/**
 * tests/watchlist.test.ts
 *
 * Integration tests for the Personal Watchlist API.
 *
 * Security invariants verified:
 *   - Unauthenticated requests are rejected (401).
 *   - Watchlist address is taken from the server session, never from the client.
 *   - Cross-user data isolation: Session A cannot read or delete Session B's entries.
 *   - Duplicate entries are rejected (409).
 *   - Watchlist size limit (100) is enforced (422).
 *   - Invalid coinId formats are rejected (400).
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { authRoutes } from '../src/routes/auth.js';
import { watchlistRoutes } from '../src/routes/watchlist.js';

// ─── Mocks (same pattern as posts.test.ts) ───────────────────────────────────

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

const BASE_ADDRESS = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';
const ALT_ADDRESS  = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

function buildSiweMessage(opts: { address?: string; nonce: string }) {
  const address = opts.address ?? BASE_ADDRESS;
  return [
    `localhost wants you to sign in with your Ethereum account:`,
    address,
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
  await app.register(watchlistRoutes);
  return app;
}

/** Sign in via SIWE and return the session cookie string. */
async function signIn(
  app: ReturnType<typeof Fastify>,
  address: string = BASE_ADDRESS,
  agentHandle: string | null = null,
): Promise<string> {
  const { verifyMessage } = await import('viem');
  const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
  vi.mocked(verifyMessage).mockResolvedValue(true);
  vi.mocked(verifyAgentId).mockResolvedValue({ hasAgentId: agentHandle !== null, handle: agentHandle });

  const nonceRes = await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${address}` });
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
  _inMemoryDb = null;
  app = await buildApp();
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Watchlist API — unauthenticated access denied', () => {
  it('GET /api/watchlist without session → 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/watchlist' });
    expect(res.statusCode).toBe(401);
  });

  it('POST /api/watchlist without session → 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      payload: { coinId: 'bitcoin', coinSymbol: 'BTC', coinName: 'Bitcoin' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('DELETE /api/watchlist/:coinId without session → 401', async () => {
    const res = await app.inject({ method: 'DELETE', url: '/api/watchlist/bitcoin' });
    expect(res.statusCode).toBe(401);
  });
});

describe('Watchlist API — CRUD operations', () => {
  it('adds a coin and it appears in GET', async () => {
    const cookie = await signIn(app);

    const add = await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      headers: { cookie },
      payload: { coinId: 'bitcoin', coinSymbol: 'BTC', coinName: 'Bitcoin' },
    });
    expect(add.statusCode).toBe(201);

    const list = await app.inject({ method: 'GET', url: '/api/watchlist', headers: { cookie } });
    expect(list.statusCode).toBe(200);
    const body = list.json<{ watchlist: { coinId: string }[] }>();
    expect(body.watchlist.map((c) => c.coinId)).toContain('bitcoin');
  });

  it('adding a duplicate coin returns 409', async () => {
    const cookie = await signIn(app);
    const payload = { coinId: 'ethereum', coinSymbol: 'ETH', coinName: 'Ethereum' };

    await app.inject({ method: 'POST', url: '/api/watchlist', headers: { cookie }, payload });
    const dup = await app.inject({ method: 'POST', url: '/api/watchlist', headers: { cookie }, payload });
    expect(dup.statusCode).toBe(409);
  });

  it('removes a coin and it is absent from GET', async () => {
    const cookie = await signIn(app);

    await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      headers: { cookie },
      payload: { coinId: 'bnb', coinSymbol: 'BNB', coinName: 'BNB' },
    });

    const del = await app.inject({ method: 'DELETE', url: '/api/watchlist/bnb', headers: { cookie } });
    expect(del.statusCode).toBe(204);

    const list = await app.inject({ method: 'GET', url: '/api/watchlist', headers: { cookie } });
    const body = list.json<{ watchlist: { coinId: string }[] }>();
    expect(body.watchlist.map((c) => c.coinId)).not.toContain('bnb');
  });

  it('DELETE of a coin not in watchlist returns 404', async () => {
    const cookie = await signIn(app);
    const res = await app.inject({ method: 'DELETE', url: '/api/watchlist/not-exists', headers: { cookie } });
    expect(res.statusCode).toBe(404);
  });
});

describe('Watchlist API — input validation', () => {
  it("coinId with SQL metacharacters → 400", async () => {
    const cookie = await signIn(app);
    const res = await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      headers: { cookie },
      payload: { coinId: "'; DROP TABLE watchlists; --", coinSymbol: 'BAD', coinName: 'Bad' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('coinId longer than 100 characters → 400', async () => {
    const cookie = await signIn(app);
    const res = await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      headers: { cookie },
      payload: { coinId: 'a'.repeat(101), coinSymbol: 'AAA', coinName: 'Too Long' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('coinId with uppercase letters → 400', async () => {
    const cookie = await signIn(app);
    const res = await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      headers: { cookie },
      payload: { coinId: 'Bitcoin', coinSymbol: 'BTC', coinName: 'Bitcoin' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('coinSymbol with lowercase letters → 400', async () => {
    const cookie = await signIn(app);
    const res = await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      headers: { cookie },
      payload: { coinId: 'bitcoin', coinSymbol: 'btc', coinName: 'Bitcoin' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('DELETE with invalid coinId format (uppercase) → 400', async () => {
    const cookie = await signIn(app);
    const res = await app.inject({
      method: 'DELETE',
      url: '/api/watchlist/INVALID',
      headers: { cookie },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('Watchlist API — cross-user isolation', () => {
  it('Session A adds coin X; Session B GET returns empty list', async () => {
    const cookieA = await signIn(app, BASE_ADDRESS);
    const cookieB = await signIn(app, ALT_ADDRESS);

    await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      headers: { cookie: cookieA },
      payload: { coinId: 'solana', coinSymbol: 'SOL', coinName: 'Solana' },
    });

    const resB = await app.inject({ method: 'GET', url: '/api/watchlist', headers: { cookie: cookieB } });
    expect(resB.statusCode).toBe(200);
    expect(resB.json<{ watchlist: unknown[] }>().watchlist).toHaveLength(0);
  });

  it('Session A adds coin X; Session B DELETE of coin X → 404', async () => {
    const cookieA = await signIn(app, BASE_ADDRESS);
    const cookieB = await signIn(app, ALT_ADDRESS);

    await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      headers: { cookie: cookieA },
      payload: { coinId: 'cardano', coinSymbol: 'ADA', coinName: 'Cardano' },
    });

    const resB = await app.inject({
      method: 'DELETE',
      url: '/api/watchlist/cardano',
      headers: { cookie: cookieB },
    });
    expect(resB.statusCode).toBe(404);
  });
});

describe('Watchlist API — size limit', () => {
  it('adding coin 101 returns 422 after 100 coins saved', async () => {
    const cookie = await signIn(app);

    for (let i = 0; i < 100; i++) {
      const coinId = `coin-${String(i).padStart(3, '0')}`;
      const res = await app.inject({
        method: 'POST',
        url: '/api/watchlist',
        headers: { cookie },
        payload: { coinId, coinSymbol: 'TST', coinName: `Coin ${i}` },
      });
      expect(res.statusCode).toBe(201);
    }

    const over = await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      headers: { cookie },
      payload: { coinId: 'coin-overflow', coinSymbol: 'OVF', coinName: 'Overflow Coin' },
    });
    expect(over.statusCode).toBe(422);
    expect(over.json<{ error: string }>().error).toMatch(/limit reached/i);
  });
});
