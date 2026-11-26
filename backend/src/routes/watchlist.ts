/**
 * routes/watchlist.ts
 *
 * Personal Watchlist routes — authenticated users (any wallet, Agent ID not required).
 *
 * Security invariants:
 *   - `address` written to the DB is ALWAYS taken from the validated server session.
 *     The client cannot supply, override, or spoof the owner address.
 *   - GET/DELETE queries are scoped to `session.address` — no cross-user data can leak.
 *   - Watchlist is capped at 100 entries per address (enforced before INSERT).
 *
 * Endpoints:
 *   GET    /api/watchlist          — list saved coins for the session wallet
 *   POST   /api/watchlist          — add a coin
 *   DELETE /api/watchlist/:coinId  — remove a coin
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getDb } from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';

// ─── Input validation schemas ────────────────────────────────────────────────

const CoinIdParam = z.string().min(1).max(100).regex(/^[a-z0-9-]+$/, 'Invalid coin ID');

const AddCoinBody = z.object({
  coinId:     CoinIdParam,
  coinSymbol: z.string().min(1).max(20).regex(/^[A-Z0-9]+$/, 'Invalid coin symbol'),
  coinName:   z.string().min(1).max(100),
});

const WATCHLIST_LIMIT = 100;

// ─── Route types ─────────────────────────────────────────────────────────────

interface WatchlistRow {
  id: number;
  coin_id: string;
  coin_symbol: string;
  coin_name: string;
  added_at: number;
}

// ─── Plugin ──────────────────────────────────────────────────────────────────

export async function watchlistRoutes(app: FastifyInstance): Promise<void> {
  /**
   * GET /api/watchlist
   * Returns saved coins for the authenticated session address only.
   */
  app.get('/api/watchlist', { preHandler: requireAuth }, async (request, reply) => {
    const address = request.session!.address;
    const db = getDb();

    const rows = db
      .prepare(
        `SELECT id, coin_id, coin_symbol, coin_name, added_at
         FROM watchlists
         WHERE address = ?
         ORDER BY added_at DESC`,
      )
      .all(address) as unknown as WatchlistRow[];

    return reply.code(200).send({
      watchlist: rows.map((r) => ({
        coinId:     r.coin_id,
        coinSymbol: r.coin_symbol,
        coinName:   r.coin_name,
        addedAt:    r.added_at,
      })),
    });
  });

  /**
   * POST /api/watchlist
   * Adds a coin to the authenticated user's watchlist.
   * Returns 409 if the coin is already saved.
   * Returns 422 if the watchlist limit (100) is reached.
   */
  app.post('/api/watchlist', { preHandler: requireAuth }, async (request, reply) => {
    const parsed = AddCoinBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
    }

    const { coinId, coinSymbol, coinName } = parsed.data;
    const address = request.session!.address;
    const db = getDb();

    // Enforce size limit
    const { cnt } = db
      .prepare('SELECT COUNT(*) AS cnt FROM watchlists WHERE address = ?')
      .get(address) as { cnt: number };

    if (cnt >= WATCHLIST_LIMIT) {
      return reply.code(422).send({ error: `Watchlist limit reached (${WATCHLIST_LIMIT} coins).` });
    }

    try {
      db.prepare(
        `INSERT INTO watchlists (address, coin_id, coin_symbol, coin_name)
         VALUES (?, ?, ?, ?)`,
      ).run(address, coinId, coinSymbol, coinName);
    } catch (err: unknown) {
      // UNIQUE(address, coin_id) violation
      if (
        err instanceof Error &&
        err.message.includes('UNIQUE constraint failed')
      ) {
        return reply.code(409).send({ error: 'Coin already in watchlist.' });
      }
      throw err;
    }

    return reply.code(201).send({ ok: true });
  });

  /**
   * DELETE /api/watchlist/:coinId
   * Removes a coin from the authenticated user's watchlist.
   * Always scoped to session.address — cannot delete another user's entries.
   * Returns 404 if the coin is not in this user's watchlist.
   */
  app.delete('/api/watchlist/:coinId', { preHandler: requireAuth }, async (request, reply) => {
    const { coinId } = request.params as { coinId: string };

    const paramCheck = CoinIdParam.safeParse(coinId);
    if (!paramCheck.success) {
      return reply.code(400).send({ error: 'Invalid coin ID.' });
    }

    const address = request.session!.address;
    const db = getDb();

    const result = db
      .prepare('DELETE FROM watchlists WHERE address = ? AND coin_id = ?')
      .run(address, coinId);

    if ((result as unknown as { changes: number }).changes === 0) {
      return reply.code(404).send({ error: 'Coin not found in your watchlist.' });
    }

    return reply.code(204).send();
  });
}
