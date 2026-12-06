/**
 * src/index.ts
 *
 * Fastify application entry point.
 * Registers plugins, rate-limiting, CORS, cookie handling, and routes.
 */
import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyRateLimit from '@fastify/rate-limit';
import { loadEnv } from './config/env.js';
import { getDb } from './db/schema.js';
import { initAgentIdVerifier } from './services/agentIdVerifier.js';
import { initAgentIdActivity } from './services/agentIdActivity.js';
import { purgeExpiredSessions } from './services/sessionStore.js';
import { authRoutes } from './routes/auth.js';
import { postsRoutes } from './routes/posts.js';
import { watchlistRoutes } from './routes/watchlist.js';
import { adminActivityRoutes } from './routes/adminActivity.js';
import { telegramRoutes } from './routes/telegram.js';
import { settingsRoutes } from './routes/settings.js';

async function buildApp() {
  const cfg = loadEnv();

  const app = Fastify({
    logger: cfg.NODE_ENV !== 'test',
    trustProxy: true,
  });

  // ─── Plugins ────────────────────────────────────────────────────────────

  await app.register(fastifyCors, {
    origin: (origin, cb) => {
      if (!origin) {
        // No Origin header → server-to-server / same-origin / curl request.
        // These are NOT browser CORS requests; they receive no CORS headers.
        // We must NOT grant Access-Control-Allow-Origin to null-origin
        // browser requests (sandboxed iframes, data: URLs, etc.).
        // cb(null, false) means: serve the request, but add no CORS headers.
        cb(null, false);
      } else if (cfg.CORS_ORIGINS.includes(origin)) {
        cb(null, true);
      } else {
        cb(new Error(`CORS: origin '${origin}' not allowed`), false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  await app.register(fastifyCookie, {
    secret: cfg.COOKIE_SECRET,
  });

  await app.register(fastifyRateLimit, {
    global: true,
    max: 100,
    timeWindow: '1 minute',
    errorResponseBuilder: () => ({
      error: 'Too many requests. Please wait before retrying.',
    }),
  });

  // ─── Routes ─────────────────────────────────────────────────────────────

  await app.register(authRoutes);
  await app.register(postsRoutes);
  await app.register(watchlistRoutes);
  await app.register(adminActivityRoutes);
  await app.register(telegramRoutes);
  await app.register(settingsRoutes);

  // ─── Health check ────────────────────────────────────────────────────────

  app.get('/api/health', async () => ({ status: 'ok', ts: new Date().toISOString() }));

  // ─── Error handler ───────────────────────────────────────────────────────

  app.setErrorHandler((error, _request, reply) => {
    // Don't leak internal details in production
    const errObj = error as { message?: string; statusCode?: number };
    const msg = cfg.NODE_ENV === 'production' ? 'Internal server error.' : (errObj.message ?? 'Unknown error.');
    reply.code(errObj.statusCode ?? 500).send({ error: msg });
  });

  return app;
}

async function main() {
  const cfg = loadEnv();

  // Ensure DB is initialised (creates tables + seeds) before serving
  getDb();

  // Initialise Agent ID verifier & on-chain activity scanner (connects to BSC RPC)
  initAgentIdVerifier(cfg.BSC_RPC_URL, cfg.AGENT_ID_REGISTRY_ADDRESS);
  initAgentIdActivity(
    cfg.BSC_RPC_URL,
    cfg.PARTICIPATING_CONTRACTS,
    cfg.AGENT_ID_ACTIVITY_LOOKBACK_BLOCKS,
  );

  // Purge expired sessions every 30 minutes
  setInterval(purgeExpiredSessions, 30 * 60_000);

  const app = await buildApp();

  // Read HOST and PORT directly from the environment for the listen call.
  // This ensures the server always binds to 0.0.0.0 on Render (where HOST is
  // injected as 0.0.0.0) and respects Render's auto-injected PORT value.
  // Validation prevents NaN or non-positive values reaching Fastify.
  const listenHost = process.env['HOST'] || '0.0.0.0';
  const rawPort = Number(process.env['PORT']);
  const listenPort = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : cfg.PORT;

  try {
    await app.listen({ port: listenPort, host: listenHost });
    console.log(`[server] Crypto Forever backend listening on http://${listenHost}:${listenPort}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

export { buildApp };

main();
