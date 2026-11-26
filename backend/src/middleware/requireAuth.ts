/**
 * middleware/requireAuth.ts
 *
 * Reads the session cookie, validates the session, and attaches it to the request.
 * Returns HTTP 401 if the session is missing, invalid, or expired.
 */
import type { FastifyRequest, FastifyReply } from 'fastify';
import { getSession, type SessionData } from '../services/sessionStore.js';

export const COOKIE_NAME = 'crypto_forever_session';

// Augment the Fastify request type for TypeScript
declare module 'fastify' {
  interface FastifyRequest {
    session?: SessionData;
  }
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const rawCookie = request.cookies[COOKIE_NAME];
  if (!rawCookie) {
    return reply.code(401).send({ error: 'Authentication required.' });
  }

  const unsigned = request.unsignCookie(rawCookie);
  if (!unsigned.valid || !unsigned.value) {
    reply.clearCookie(COOKIE_NAME, { path: '/' });
    return reply.code(401).send({ error: 'Session expired or invalid. Please sign in again.' });
  }

  const session = getSession(unsigned.value);
  if (!session) {
    // Clear stale cookie
    reply.clearCookie(COOKIE_NAME, { path: '/' });
    return reply.code(401).send({ error: 'Session expired or invalid. Please sign in again.' });
  }

  request.session = session;
}
