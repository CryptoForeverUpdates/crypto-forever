/**
 * middleware/requireAdmin.ts
 *
 * Runs after requireAuth. Rejects with 403 if the authenticated user
 * is not an admin (determined server-side from the ADMIN_ADDRESSES allowlist).
 * Never trusts client-supplied role fields.
 */
import type { FastifyRequest, FastifyReply } from 'fastify';

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!request.session) {
    return reply.code(401).send({ error: 'Authentication required.' });
  }
  if (!request.session.isAdmin) {
    return reply.code(403).send({ error: 'Admin access required.' });
  }
}
