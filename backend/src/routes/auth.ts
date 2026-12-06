/**
 * routes/auth.ts
 *
 * Authentication routes using EIP-4361 Sign-In with Ethereum (SIWE).
 *
 * Endpoints:
 *   GET  /api/auth/nonce   — Issue a fresh nonce for a wallet address
 *   POST /api/auth/verify  — Verify SIWE signature + establish session
 *   POST /api/auth/logout  — Destroy session
 *   GET  /api/auth/session — Return current session info (requires auth)
 */
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { verifyMessage } from 'viem';
import { loadEnv } from '../config/env.js';
import { generateNonce, consumeNonce } from '../services/nonceStore.js';
import { createSession, deleteSession } from '../services/sessionStore.js';
import { verifyAgentId } from '../services/agentIdVerifier.js';
import { requireAuth, COOKIE_NAME } from '../middleware/requireAuth.js';

// ─── Schemas ────────────────────────────────────────────────────────────────

const EthAddressSchema = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/, 'Invalid Ethereum address');

const NonceQuerySchema = z.object({ address: EthAddressSchema });

const VerifyBodySchema = z.object({
  message: z.string().min(1),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/, 'Invalid signature'),
});

// ─── SIWE Message Parser ─────────────────────────────────────────────────────

interface ParsedSiwe {
  domain: string;
  address: string;
  uri: string;
  chainId: number;
  nonce: string;
  issuedAt: string;
}

function parseSiweMessage(message: string): ParsedSiwe | null {
  try {
    const lines = message.split('\n').map((l) => l.trim());

    // Line 0: "{domain} wants you to sign in with your Ethereum account:"
    const domainMatch = lines[0]?.match(/^(.+) wants you to sign in with your Ethereum account:$/);
    if (!domainMatch) return null;

    const domain = domainMatch[1] ?? '';
    const address = lines[1] ?? '';

    const extract = (key: string): string => {
      const prefix = `${key}: `;
      const line = lines.find((l) => l.startsWith(prefix));
      return line ? line.slice(prefix.length).trim() : '';
    };

    const uri = extract('URI');
    const chainIdStr = extract('Chain ID');
    const nonce = extract('Nonce');
    const issuedAt = extract('Issued At');

    if (!domain || !address || !uri || !chainIdStr || !nonce || !issuedAt) return null;

    return { domain, address, uri, chainId: Number(chainIdStr), nonce, issuedAt };
  } catch {
    return null;
  }
}

// ─── Route Plugin ────────────────────────────────────────────────────────────

export async function authRoutes(app: FastifyInstance): Promise<void> {
  const cfg = loadEnv();

  /**
   * GET /api/auth/nonce?address=0x...
   * Returns a fresh nonce for the specified wallet address.
   */
  app.get('/api/auth/nonce', async (request: FastifyRequest, reply: FastifyReply) => {
    const parseResult = NonceQuerySchema.safeParse(request.query);
    if (!parseResult.success) {
      return reply.code(400).send({ error: 'Invalid address.', details: parseResult.error.flatten() });
    }

    const { address } = parseResult.data;
    const { nonce, issuedAt, expiresAt } = generateNonce(address);

    return reply.send({
      nonce,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      domain: cfg.SIWE_DOMAIN,
      uri: cfg.SIWE_URI,
      chainId: cfg.SIWE_CHAIN_ID,
    });
  });

  /**
   * POST /api/auth/verify
   * Verifies an EIP-4361 SIWE message + signature.
   * On success, creates a session and sets an HttpOnly cookie.
   */
  app.post('/api/auth/verify', async (request: FastifyRequest, reply: FastifyReply) => {
    const parseResult = VerifyBodySchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.code(400).send({ error: 'Invalid request.', details: parseResult.error.flatten() });
    }

    const { message, signature } = parseResult.data;

    // 1. Parse SIWE message
    const parsed = parseSiweMessage(message);
    if (!parsed) {
      return reply.code(400).send({ error: 'Malformed SIWE message.' });
    }

    // 2. Validate domain
    if (parsed.domain !== cfg.SIWE_DOMAIN) {
      return reply.code(400).send({ error: 'SIWE domain mismatch.' });
    }

    // 3. Validate chainId
    if (parsed.chainId !== cfg.SIWE_CHAIN_ID) {
      return reply.code(400).send({ error: `SIWE chainId must be ${cfg.SIWE_CHAIN_ID}.` });
    }

    // 4. Validate URI
    if (parsed.uri !== cfg.SIWE_URI) {
      return reply.code(400).send({ error: 'SIWE URI mismatch.' });
    }

    // 5. Validate address format
    if (!EthAddressSchema.safeParse(parsed.address).success) {
      return reply.code(400).send({ error: 'Invalid address in SIWE message.' });
    }

    const address = parsed.address.toLowerCase() as `0x${string}`;

    // 5. Verify signature first (before consuming nonce, to avoid burning nonce on bad sig)
    let sigValid = false;
    try {
      sigValid = await verifyMessage({
        address,
        message,
        signature: signature as `0x${string}`,
      });
    } catch {
      return reply.code(400).send({ error: 'Signature verification failed.' });
    }

    if (!sigValid) {
      return reply.code(401).send({ error: 'Invalid signature.' });
    }

    // 6. Consume nonce (validates expiry + single-use atomically)
    // Done after sig check so valid nonces aren't burned on bad signatures
    try {
      consumeNonce(address, parsed.nonce);
    } catch (err) {
      return reply.code(400).send({ error: (err as Error).message });
    }

    // 7. Check Agent ID ownership (FAIL-CLOSED)
    //
    // SECURITY INVARIANT: an RPC error must NEVER be treated as proof of
    // Agent ID ownership. If the BNB Chain RPC is unavailable, times out, or
    // returns an invalid response, agentIdHandle stays null and the session is
    // created without Agent ID access. The user can still sign in but all
    // Agent ID-gated routes will return 403 until a successful RPC check.
    let agentIdHandle: string | null = null;
    let agentIdStatus: 'verified' | 'unverified' | 'unavailable' = 'unverified';
    let agentIdRpcWarning: string | null = null;
    try {
      const result = await verifyAgentId(address);
      agentIdHandle = result.handle;
      agentIdStatus = result.handle ? 'verified' : 'unverified';
    } catch (err) {
      // RPC failure → no Agent ID access granted (fail-closed).
      agentIdStatus = 'unavailable';
      agentIdRpcWarning =
        'Agent ID verification is temporarily unavailable. ' +
        'Member verification status remains unverified until the check succeeds. ' +
        'Please sign in again later.';
      // Log only a sanitised message — do not log the raw error, which may
      // contain internal RPC hostnames, IPs, or authentication tokens.
      const errMsg = err instanceof Error ? err.message.slice(0, 120) : 'unknown error';
      console.warn(`[auth/verify] Agent ID RPC check failed (${errMsg}) — session created with no Agent ID access.`);
    }

    // 8. Determine admin from server-side allowlist
    const isAdmin = cfg.ADMIN_ADDRESSES.has(address);

    // 9. Create session
    const session = createSession(address, agentIdHandle, isAdmin, agentIdStatus);

    // 10. Set signed HttpOnly session cookie
    reply.setCookie(COOKIE_NAME, session.id, {
      httpOnly: true,
      signed: true,
      secure: cfg.COOKIE_SECURE,
      sameSite: cfg.COOKIE_SAME_SITE,
      path: '/',
      maxAge: cfg.SESSION_TTL_HOURS * 3_600,
    });

    return reply.send({
      address,
      agentIdHandle,
      agentIdStatus,
      isAdmin,
      agentIdRpcWarning,   // null on success; human-readable message on RPC failure
      expiresAt: session.expiresAt.toISOString(),
    });
  });

  /**
   * POST /api/auth/logout
   * Destroys the current session and clears the cookie.
   */
  app.post('/api/auth/logout', async (request: FastifyRequest, reply: FastifyReply) => {
    const rawCookie = request.cookies[COOKIE_NAME];
    if (rawCookie) {
      const unsigned = request.unsignCookie(rawCookie);
      if (unsigned.valid && unsigned.value) {
        deleteSession(unsigned.value);
      }
    }
    reply.clearCookie(COOKIE_NAME, { path: '/' });
    return reply.send({ message: 'Signed out successfully.' });
  });

  /**
   * GET /api/auth/session
   * Returns the current session info if authenticated, else 401.
   */
  app.get(
    '/api/auth/session',
    { preHandler: [requireAuth] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { session } = request;
      return reply.send({
        address: session!.address,
        agentIdHandle: session!.agentIdHandle,
        agentIdStatus: session!.agentIdStatus,
        isAdmin: session!.isAdmin,
        expiresAt: session!.expiresAt.toISOString(),
      });
    },
  );
}
