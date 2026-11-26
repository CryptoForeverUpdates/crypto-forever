/**
 * middleware/requireAgentId.ts
 *
 * Runs after requireAuth. Rejects with 403 if the authenticated user
 * does not hold an Agent ID (i.e., their handle is null).
 */
import type { FastifyRequest, FastifyReply } from 'fastify';

export async function requireAgentId(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!request.session) {
    return reply.code(401).send({ error: 'Authentication required.' });
  }
  if (!request.session.agentIdHandle) {
    return reply.code(403).send({
      error: 'Agent ID required.',
      detail: 'This content is exclusively for Agent ID holders. Mint your free Agent ID on BNB Chain to continue.',
    });
  }
}
