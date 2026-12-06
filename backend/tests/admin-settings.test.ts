/**
 * tests/admin-settings.test.ts
 *
 * Verifies public GET /api/settings and admin-only PATCH /api/admin/settings:
 *  1. Public GET /api/settings returns safe defaults without authentication
 *  2. Unauthenticated PATCH /api/admin/settings returns HTTP 401
 *  3. Non-admin authenticated PATCH /api/admin/settings returns HTTP 403
 *  4. Empty ADMIN_ADDRESSES denies all admin settings updates (HTTP 403)
 *  5. Authorized admin can update announcement banner, hero copy, and market display settings
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { authRoutes } from '../src/routes/auth.js';
import { settingsRoutes } from '../src/routes/settings.js';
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

const ADMIN_ADDRESS = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const USER_ADDRESS = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';

function buildSiweMessage(address: string, nonce: string): string {
  return [
    'localhost wants you to sign in with your Ethereum account:',
    address,
    '',
    'Sign in to Crypto Forever',
    '',
    'URI: http://localhost:5173',
    'Version: 1',
    'Chain ID: 56',
    `Nonce: ${nonce}`,
    `Issued At: ${new Date().toISOString()}`,
  ].join('\n');
}

async function buildApp() {
  const app = Fastify({ logger: false });
  await app.register(fastifyCookie, {
    secret: 'test-cookie-secret-minimum-64-chars-long-01234567890123456789012345',
  });
  await app.register(authRoutes);
  await app.register(settingsRoutes);
  return app;
}

async function signIn(app: ReturnType<typeof Fastify>, address: string, agentHandle: string | null) {
  const { verifyMessage } = await import('viem');
  const { verifyAgentId } = await import('../src/services/agentIdVerifier.js');
  vi.mocked(verifyMessage).mockResolvedValue(true);
  vi.mocked(verifyAgentId).mockResolvedValue({
    hasAgentId: agentHandle !== null,
    handle: agentHandle,
  });

  const nonceRes = await app.inject({ method: 'GET', url: `/api/auth/nonce?address=${address}` });
  const nonce = (nonceRes.json() as { nonce: string }).nonce;

  const verifyRes = await app.inject({
    method: 'POST',
    url: '/api/auth/verify',
    payload: { message: buildSiweMessage(address, nonce), signature: '0xdeadbeef' },
  });

  const c = verifyRes.cookies[0]!;
  return `${c.name}=${c.value}`;
}

beforeEach(() => {
  _inMemoryDb?.close();
  _inMemoryDb = null;
  _resetConfigForTest();

  process.env['SIWE_DOMAIN'] = 'localhost';
  process.env['SIWE_URI'] = 'http://localhost:5173';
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

describe('Site Settings & Announcements CMS', () => {
  it('returns default settings publicly via GET /api/settings', async () => {
    const app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/settings' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      settings: {
        marketPageSize: number;
        marketShowGainersLosers: boolean;
        marketShowSparklines: boolean;
        heroTitle: string;
        announcementText: string;
      };
    };
    expect(body.settings.marketPageSize).toBe(50);
    expect(body.settings.marketShowGainersLosers).toBe(true);
    expect(body.settings.marketShowSparklines).toBe(true);
    expect(body.settings.heroTitle.length).toBeGreaterThan(0);
    await app.close();
  });

  it('rejects unauthenticated PATCH /api/admin/settings with 401', async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/settings',
      payload: { marketPageSize: 25 },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('rejects non-admin PATCH /api/admin/settings with 403', async () => {
    const app = await buildApp();
    const userCookie = await signIn(app, USER_ADDRESS, 'alice.ai');

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/settings',
      headers: { cookie: userCookie },
      payload: { marketPageSize: 25 },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('denies admin settings access when ADMIN_ADDRESSES is empty', async () => {
    _resetConfigForTest();
    process.env['ADMIN_ADDRESSES'] = '';

    const app = await buildApp();
    const formerAdminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');

    const res = await app.inject({
      method: 'PATCH',
      url: '/api/admin/settings',
      headers: { cookie: formerAdminCookie },
      payload: { marketPageSize: 25 },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it('allows authorized admin to update announcement, hero text, and market settings', async () => {
    const app = await buildApp();
    const adminCookie = await signIn(app, ADMIN_ADDRESS, 'admin.ai');

    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/admin/settings',
      headers: { cookie: adminCookie },
      payload: {
        marketPageSize: 100,
        marketShowGainersLosers: false,
        marketShowSparklines: false,
        heroTitle: 'Updated Market Intelligence',
        announcementText: 'Scheduled maintenance complete.',
      },
    });
    expect(patchRes.statusCode).toBe(200);

    const publicRes = await app.inject({ method: 'GET', url: '/api/settings' });
    expect(publicRes.statusCode).toBe(200);
    const { settings } = publicRes.json() as {
      settings: {
        marketPageSize: number;
        marketShowGainersLosers: boolean;
        marketShowSparklines: boolean;
        heroTitle: string;
        announcementText: string;
      };
    };
    expect(settings.marketPageSize).toBe(100);
    expect(settings.marketShowGainersLosers).toBe(false);
    expect(settings.marketShowSparklines).toBe(false);
    expect(settings.heroTitle).toBe('Updated Market Intelligence');
    expect(settings.announcementText).toBe('Scheduled maintenance complete.');
    await app.close();
  });
});
