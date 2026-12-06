/**
 * routes/telegram.ts
 *
 * Telegram Channel CMS webhook and safe media proxy routes:
 *   - POST /api/telegram/webhook           — Verified Telegram Bot API webhook
 *   - GET  /api/media/telegram/:fileId     — Server-side image proxy (never exposes bot token)
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { loadEnv } from '../config/env.js';
import { getDb } from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import {
  getTelegramSyncStatus,
  MAX_TELEGRAM_IMAGE_BYTES,
  processTelegramWebhookUpdate,
  recordTelegramSyncLog,
  TELEGRAM_FILE_ID_RE,
  TelegramUpdateSchema,
  verifyWebhookSecret,
} from '../services/telegramCms.js';

const WEBHOOK_BODY_LIMIT_BYTES = 65_536; // 64 KB max JSON update payload
const MEDIA_FETCH_TIMEOUT_MS = 10_000;

const SAFE_IMAGE_EXTENSIONS: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const FileIdParamSchema = z.object({
  fileId: z.string().regex(TELEGRAM_FILE_ID_RE, 'Invalid Telegram file identifier.'),
});

function inferSafeImageContentType(filePath: string, upstreamType: string | null): string | null {
  const lowerPath = filePath.toLowerCase();
  for (const [ext, mime] of Object.entries(SAFE_IMAGE_EXTENSIONS)) {
    if (lowerPath.endsWith(ext)) {
      if (upstreamType && upstreamType.toLowerCase().startsWith('image/')) {
        return upstreamType.split(';')[0]!.trim();
      }
      return mime;
    }
  }
  return null;
}

export async function telegramRoutes(app: FastifyInstance): Promise<void> {
  /**
   * POST /api/telegram/webhook
   * Receives updates from Telegram Bot API.
   * Enforces:
   *  - Server-side configuration check (TELEGRAM_WEBHOOK_SECRET & TELEGRAM_ALLOWED_CHANNEL_ID)
   *  - Constant-time X-Telegram-Bot-Api-Secret-Token verification
   *  - Strict 64 KB body limit + Zod schema validation
   *  - Channel-only & single-channel authorization
   */
  app.post(
    '/api/telegram/webhook',
    { bodyLimit: WEBHOOK_BODY_LIMIT_BYTES },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const cfg = loadEnv();

      if (!cfg.TELEGRAM_WEBHOOK_SECRET || !cfg.TELEGRAM_ALLOWED_CHANNEL_ID) {
        recordTelegramSyncLog({
          eventType: 'webhook',
          outcome: 'error',
          detail: 'Telegram webhook integration is not configured.',
        });
        return reply.code(503).send({
          error: 'Telegram webhook integration is not configured.',
        });
      }

      const secretHeader = request.headers['x-telegram-bot-api-secret-token'];
      if (!verifyWebhookSecret(secretHeader, cfg.TELEGRAM_WEBHOOK_SECRET)) {
        recordTelegramSyncLog({
          eventType: 'webhook_auth',
          outcome: 'rejected',
          detail: 'Invalid or missing webhook secret token.',
        });
        return reply.code(401).send({ error: 'Invalid webhook secret token.' });
      }

      const parsed = TelegramUpdateSchema.safeParse(request.body);
      if (!parsed.success) {
        recordTelegramSyncLog({
          eventType: 'webhook_payload',
          outcome: 'rejected',
          detail: 'Invalid Telegram webhook payload.',
        });
        return reply.code(400).send({
          error: 'Invalid Telegram webhook payload.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const update = parsed.data;
      const eventType = update.channel_post
        ? 'channel_post'
        : update.edited_channel_post
          ? 'edited_channel_post'
          : update.deleted_channel_post
            ? 'deleted_channel_post'
            : update.deleted_channel_posts
              ? 'deleted_channel_posts'
              : 'unsupported';

      const msgChat =
        update.channel_post?.chat ??
        update.edited_channel_post?.chat ??
        update.deleted_channel_post?.chat ??
        update.deleted_channel_posts?.chat;
      const msgId =
        update.channel_post?.message_id ??
        update.edited_channel_post?.message_id ??
        update.deleted_channel_post?.message_id ??
        update.deleted_channel_posts?.message_ids[0] ??
        null;

      const result = processTelegramWebhookUpdate(
        update,
        cfg.TELEGRAM_ALLOWED_CHANNEL_ID,
      );

      if (!result.ok) {
        recordTelegramSyncLog({
          updateId: update.update_id,
          chatId: msgChat ? String(msgChat.id) : null,
          messageId: msgId,
          eventType,
          outcome: 'rejected',
          detail: result.error,
        });
        return reply.code(result.statusCode).send({ error: result.error });
      }

      const isIgnored =
        result.action === 'duplicate_ignored' ||
        result.action === 'stale_ignored' ||
        result.action === 'deleted_tombstone_ignored';

      recordTelegramSyncLog({
        updateId: update.update_id,
        chatId: msgChat ? String(msgChat.id) : null,
        messageId: msgId,
        eventType,
        outcome: isIgnored ? 'ignored' : 'success',
        detail: `action=${result.action}${result.postId ? ` postId=${result.postId}` : ''}`,
      });

      return reply.send({
        ok: true,
        action: result.action,
        postId: result.postId,
      });
    },
  );

  /**
   * GET /api/admin/telegram/status
   * Admin-only endpoint exposing Telegram sync summary & recent logs (no secrets).
   */
  app.get(
    '/api/admin/telegram/status',
    { preHandler: [requireAuth, requireAdmin] },
    async (_request: FastifyRequest, reply: FastifyReply) => {
      const cfg = loadEnv();
      const status = getTelegramSyncStatus(cfg);
      return reply.send(status);
    },
  );

  /**
   * GET /api/media/telegram/:fileId
   * Safely proxies raster images referenced by published Telegram posts without
   * exposing TELEGRAM_BOT_TOKEN to clients.
   */
  app.get(
    '/api/media/telegram/:fileId',
    async (request: FastifyRequest, reply: FastifyReply) => {
      const paramCheck = FileIdParamSchema.safeParse(request.params);
      if (!paramCheck.success) {
        return reply.code(400).send({ error: 'Invalid media identifier.' });
      }

      const { fileId } = paramCheck.data;
      const expectedImageUrl = `/api/media/telegram/${encodeURIComponent(fileId)}`;

      // Only serve media actively referenced by a published post
      const db = getDb();
      const postRef = db
        .prepare(`SELECT id FROM posts WHERE status = 'published' AND image_url = ? LIMIT 1`)
        .get(expectedImageUrl) as { id: string } | undefined;

      if (!postRef) {
        return reply.code(404).send({ error: 'Media not found.' });
      }

      const cfg = loadEnv();
      if (!cfg.TELEGRAM_BOT_TOKEN) {
        return reply.code(404).send({ error: 'Telegram media proxy unavailable.' });
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), MEDIA_FETCH_TIMEOUT_MS);

      try {
        const getFileRes = await fetch(
          `https://api.telegram.org/bot${cfg.TELEGRAM_BOT_TOKEN}/getFile?file_id=${encodeURIComponent(fileId)}`,
          { signal: controller.signal },
        );
        if (!getFileRes.ok) {
          return reply.code(502).send({ error: 'Unable to resolve Telegram media.' });
        }

        const fileMeta = (await getFileRes.json()) as {
          ok?: boolean;
          result?: { file_path?: string; file_size?: number };
        };
        const filePath = fileMeta.result?.file_path;
        const fileSize = fileMeta.result?.file_size;

        if (!fileMeta.ok || !filePath || (fileSize !== undefined && fileSize > MAX_TELEGRAM_IMAGE_BYTES)) {
          return reply.code(404).send({ error: 'Unsupported or oversized Telegram media.' });
        }

        // Prevent path traversal in Telegram file_path
        if (filePath.includes('..') || filePath.startsWith('/')) {
          return reply.code(400).send({ error: 'Invalid Telegram file path.' });
        }

        const fileRes = await fetch(
          `https://api.telegram.org/file/bot${cfg.TELEGRAM_BOT_TOKEN}/${filePath}`,
          { signal: controller.signal },
        );
        if (!fileRes.ok) {
          return reply.code(502).send({ error: 'Unable to fetch Telegram media.' });
        }

        const safeMime = inferSafeImageContentType(
          filePath,
          fileRes.headers.get('content-type'),
        );
        if (!safeMime) {
          return reply.code(415).send({ error: 'Unsupported media format.' });
        }

        const arrayBuf = await fileRes.arrayBuffer();
        if (arrayBuf.byteLength > MAX_TELEGRAM_IMAGE_BYTES) {
          return reply.code(413).send({ error: 'Media exceeds maximum allowed size.' });
        }

        return reply
          .header('Content-Type', safeMime)
          .header('X-Content-Type-Options', 'nosniff')
          .header('Cache-Control', 'public, max-age=3600')
          .send(Buffer.from(arrayBuf));
      } catch {
        // Never log error details that might contain bot token URLs
        return reply.code(502).send({ error: 'Media proxy request failed.' });
      } finally {
        clearTimeout(timeoutId);
      }
    },
  );
}
