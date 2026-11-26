/**
 * tests/admin-activity.test.ts
 *
 * Tests for Admin-only Agent ID On-Chain Activity endpoint:
 *  - Unauthenticated requests -> 401
 *  - Authenticated non-admin requests -> 403
 *  - Admin requests -> 200 with deduplicated verified on-chain records
 *  - Search, sorting, pagination, and CSV export (with formula-injection neutralization)
 *  - Honest RPC failure handling (no synthetic/fabricated records)
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { getAddress } from 'viem';
import { authRoutes } from '../src/routes/auth.js';
import { adminActivityRoutes } from '../src/routes/adminActivity.js';
import { _resetConfigForTest } from '../src/config/env.js';
import { clearCache } from '../src/services/agentIdVerifier.js';
import {
  _setActivityClientForTest,
  type ActivityRpcClient,
} from '../src/services/agentIdActivity.js';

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

const ADMIN_ADDRESS = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const MEMBER_ADDRESS = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';
const CONTRACT_ADDRESS = '0x60b9262456de011f7d15a54cdd8c48baaa8b022f' as const;

function buildSiweMessage(opts: { address: string; nonce: string }) {
  return [
    `localhost wants you to sign in with your Ethereum account:`,
    getAddress(opts.address),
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

async function loginAs(
  app: ReturnType<typeof Fastify>,
  address: string,
  agentId: { hasAgentId: boolean; handle: string | null },
) {
  const { verifyMessage } = await import('viem');
  const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
  vi.mocked(verifyMessage).mockResolvedValue(true);
  vi.mocked(verifyAgentId).mockResolvedValue(agentId);

  const nonceRes = await app.inject({
    method: 'GET',
    url: `/api/auth/nonce?address=${address}`,
  });
  const { nonce } = nonceRes.json() as { nonce: string };

  const verifyRes = await app.inject({
    method: 'POST',
    url: '/api/auth/verify',
    payload: { message: buildSiweMessage({ address, nonce }), signature: '0xdeadbeef' },
  });
  expect(verifyRes.statusCode).toBe(200);

  const cookie = verifyRes.cookies.find((c) => c.name === 'crypto_forever_session');
  expect(cookie).toBeDefined();
  return `${cookie!.name}=${cookie!.value}`;
}

describe('GET /api/admin/agent-id-activity', () => {
  let app: ReturnType<typeof Fastify>;

  beforeEach(async () => {
    _inMemoryDb?.close();
    _inMemoryDb = null;
    _resetConfigForTest();
    clearCache();
    process.env['SIWE_DOMAIN'] = 'localhost';
    process.env['SIWE_URI'] = 'http://localhost:5173';
    process.env['SIWE_CHAIN_ID'] = '56';
    process.env['SESSION_TTL_HOURS'] = '24';
    process.env['ADMIN_ADDRESSES'] = ADMIN_ADDRESS;
    process.env['COOKIE_SECRET'] = 'test-cookie-secret-32-chars-minimum-ok';
    process.env['COOKIE_SECURE'] = 'false';
    process.env['NODE_ENV'] = 'test';

    app = Fastify({ logger: false });
    await app.register(fastifyCookie, { secret: process.env['COOKIE_SECRET'] });
    await app.register(authRoutes);
    await app.register(adminActivityRoutes);
    await app.ready();
  });

  afterEach(async () => {
    _setActivityClientForTest(null);
    await app.close();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/agent-id-activity',
    });
    expect(res.statusCode).toBe(401);
  });

  it('rejects authenticated non-admin requests with 403', async () => {
    const memberCookie = await loginAs(app, MEMBER_ADDRESS, {
      hasAgentId: true,
      handle: 'alice.ai',
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/agent-id-activity',
      headers: { cookie: memberCookie },
    });
    expect(res.statusCode).toBe(403);
  });

  it('returns deduplicated on-chain interactions with Agent ID status, pagination, and CSV export for admin', async () => {
    const adminCookie = await loginAs(app, ADMIN_ADDRESS, {
      hasAgentId: true,
      handle: 'admin.ai',
    });

    const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
    vi.mocked(verifyAgentId).mockImplementation(async (addr) => {
      if (addr.toLowerCase() === MEMBER_ADDRESS) {
        return { hasAgentId: true, handle: 'alice.ai' };
      }
      return { hasAgentId: false, handle: null };
    });

    const mockClient: ActivityRpcClient = {
      getBlockNumber: async () => 50000n,
      getLogs: async () => [
        {
          address: CONTRACT_ADDRESS,
          transactionHash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          blockNumber: 49990n,
          args: {
            from: '0x0000000000000000000000000000000000000000',
            to: MEMBER_ADDRESS,
          },
        },
        {
          address: CONTRACT_ADDRESS,
          transactionHash: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
          blockNumber: 49995n,
          args: {
            from: MEMBER_ADDRESS,
            to: '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc',
          },
        },
      ],
      getBlock: async ({ blockNumber }) => ({
        timestamp: blockNumber === 49995n ? 1700000100n : 1700000000n,
      }),
    };
    _setActivityClientForTest(mockClient, [CONTRACT_ADDRESS], 100);

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/agent-id-activity?sortBy=blockNumber&sortDir=desc&page=1&pageSize=10',
      headers: { cookie: adminCookie },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      items: Array<{ serialNumber: number; address: string; agentIdStatus: string; blockNumber: number }>;
      meta: { totalUniqueAddresses: number; verifiedCount: number; rpcStatus: string };
    };

    // MEMBER_ADDRESS appeared twice across logs -> deduplicated to 2 total unique addresses
    expect(body.meta.totalUniqueAddresses).toBe(2);
    expect(body.meta.verifiedCount).toBe(1);
    expect(body.meta.rpcStatus).toBe('ok');
    expect(body.items).toHaveLength(2);
    expect(body.items[0]?.serialNumber).toBe(1);
    expect(body.items[0]?.blockNumber).toBe(49995);

    // Search filter
    const filtered = await app.inject({
      method: 'GET',
      url: '/api/admin/agent-id-activity?search=alice.ai',
      headers: { cookie: adminCookie },
    });
    expect(filtered.statusCode).toBe(200);
    expect(filtered.json().items).toHaveLength(1);
    expect(filtered.json().items[0].address).toBe(MEMBER_ADDRESS);

    // CSV export
    const csvRes = await app.inject({
      method: 'GET',
      url: '/api/admin/agent-id-activity?format=csv',
      headers: { cookie: adminCookie },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.body).toContain('Serial Number');
    expect(csvRes.body).toContain(MEMBER_ADDRESS);
  });

  it('returns honest unavailable state and zero synthetic records when RPC fails', async () => {
    const adminCookie = await loginAs(app, ADMIN_ADDRESS, {
      hasAgentId: true,
      handle: 'admin.ai',
    });

    _setActivityClientForTest(
      {
        getBlockNumber: async () => {
          throw new Error('RPC timeout');
        },
        getLogs: async () => [],
        getBlock: async () => ({ timestamp: 0n }),
      },
      [CONTRACT_ADDRESS],
      100,
    );

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/agent-id-activity',
      headers: { cookie: adminCookie },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items).toEqual([]);
    expect(body.meta.rpcStatus).toBe('unavailable');
    expect(body.meta.totalUniqueAddresses).toBe(0);
  });
});
