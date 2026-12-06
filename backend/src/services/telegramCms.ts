/**
 * services/telegramCms.ts
 *
 * Server-side Telegram Channel CMS processor.
 *
 * Security & Reliability invariants:
 *  - Constant-time verification of X-Telegram-Bot-Api-Secret-Token.
 *  - Restricts publishing strictly to TELEGRAM_ALLOWED_CHANNEL_ID (chat.type === 'channel').
 *  - Rejects private user messages, callbacks, and unauthorized channels.
 *  - Deduplicates by update_id (telegram_updates table) AND by unique
 *    (telegram_chat_id, telegram_message_id) index on posts.
 *  - Prevents out-of-order updates from overwriting newer edits or resurrecting
 *    deleted posts (soft-delete tombstone via status = 'deleted').
 *  - Sanitizes URLs and media references; never embeds TELEGRAM_BOT_TOKEN in DB/URLs.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db/schema.js';

export const TELEGRAM_FILE_ID_RE = /^[A-Za-z0-9_-]{8,200}$/;
export const MAX_TELEGRAM_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

// ─── Schemas ──────────────────────────────────────────────────────────────────

const TelegramChatSchema = z.object({
  id: z.union([z.number().int(), z.string().regex(/^-?\d+$/)]),
  type: z.string().optional(),
  title: z.string().max(255).optional(),
  username: z.string().max(128).optional(),
});

const TelegramEntitySchema = z.object({
  type: z.string().max(64),
  offset: z.number().int().nonnegative(),
  length: z.number().int().positive(),
  url: z.string().max(2048).optional(),
});

const TelegramPhotoSizeSchema = z.object({
  file_id: z.string().min(1).max(200),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  file_size: z.number().int().nonnegative().optional(),
});

const TelegramDocumentSchema = z.object({
  file_id: z.string().min(1).max(200),
  mime_type: z.string().max(128).optional(),
  file_size: z.number().int().nonnegative().optional(),
  file_name: z.string().max(255).optional(),
});

const TelegramMediaWithThumbSchema = z.object({
  file_id: z.string().min(1).max(200),
  thumbnail: TelegramPhotoSizeSchema.optional(),
  thumb: TelegramPhotoSizeSchema.optional(),
});

export const TelegramChannelMessageSchema = z.object({
  message_id: z.number().int().positive(),
  chat: TelegramChatSchema,
  date: z.number().int().nonnegative(),
  edit_date: z.number().int().nonnegative().optional(),
  text: z.string().max(4096).optional(),
  caption: z.string().max(2048).optional(),
  entities: z.array(TelegramEntitySchema).max(100).optional(),
  caption_entities: z.array(TelegramEntitySchema).max(100).optional(),
  photo: z.array(TelegramPhotoSizeSchema).max(10).optional(),
  document: TelegramDocumentSchema.optional(),
  video: TelegramMediaWithThumbSchema.optional(),
  animation: TelegramMediaWithThumbSchema.optional(),
});

const TelegramDeletedPostSchema = z.object({
  chat: TelegramChatSchema,
  message_id: z.number().int().positive(),
  date: z.number().int().nonnegative().optional(),
});

const TelegramDeletedPostsBatchSchema = z.object({
  chat: TelegramChatSchema,
  message_ids: z.array(z.number().int().positive()).min(1).max(100),
  date: z.number().int().nonnegative().optional(),
});

export const TelegramUpdateSchema = z
  .object({
    update_id: z.number().int().nonnegative(),
    channel_post: TelegramChannelMessageSchema.optional(),
    edited_channel_post: TelegramChannelMessageSchema.optional(),
    deleted_channel_post: TelegramDeletedPostSchema.optional(),
    deleted_channel_posts: TelegramDeletedPostsBatchSchema.optional(),
    // Explicitly detect unauthorized non-channel update kinds
    message: z.unknown().optional(),
    edited_message: z.unknown().optional(),
    callback_query: z.unknown().optional(),
  })
  .passthrough();

export type TelegramChannelMessage = z.infer<typeof TelegramChannelMessageSchema>;
export type TelegramEntity = z.infer<typeof TelegramEntitySchema>;
export type TelegramUpdate = z.infer<typeof TelegramUpdateSchema>;

// ─── Secret Verification ──────────────────────────────────────────────────────

export function verifyWebhookSecret(
  headerValue: string | string[] | undefined,
  expectedSecret: string,
): boolean {
  if (!expectedSecret || typeof headerValue !== 'string' || !headerValue) {
    return false;
  }
  const actualDigest = createHash('sha256').update(headerValue, 'utf8').digest();
  const expectedDigest = createHash('sha256').update(expectedSecret, 'utf8').digest();
  return timingSafeEqual(actualDigest, expectedDigest);
}

// ─── URL & Formatting Helpers ─────────────────────────────────────────────────

export function sanitiseTelegramUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.replace(/\0/g, '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function formatTextWithEntities(
  raw: string,
  entities: TelegramEntity[] | undefined,
): { formatted: string; primaryUrl: string | null; primaryLinkLabel: string | null } {
  const clean = raw.replace(/\0/g, '');
  if (!clean) {
    return { formatted: '', primaryUrl: null, primaryLinkLabel: null };
  }

  const sorted = [...(entities ?? [])]
    .filter((e) => e.offset >= 0 && e.length > 0 && e.offset + e.length <= clean.length)
    .sort((a, b) => a.offset - b.offset);

  let primaryUrl: string | null = null;
  let primaryLinkLabel: string | null = null;

  // Build formatted string without overlapping entity corruption
  let cursor = 0;
  let out = '';

  for (const entity of sorted) {
    if (entity.offset < cursor) continue;
    out += clean.slice(cursor, entity.offset);
    const segment = clean.slice(entity.offset, entity.offset + entity.length);

    if (entity.type === 'text_link') {
      const safe = sanitiseTelegramUrl(entity.url);
      if (safe) {
        if (!primaryUrl) {
          primaryUrl = safe;
          primaryLinkLabel = segment.trim().slice(0, 80) || 'Open Link';
        }
        out += `${segment} (${safe})`;
      } else {
        out += segment;
      }
    } else if (entity.type === 'url') {
      const candidate = segment.startsWith('http://') || segment.startsWith('https://')
        ? segment
        : `https://${segment}`;
      const safe = sanitiseTelegramUrl(candidate);
      if (safe && !primaryUrl) {
        primaryUrl = safe;
        primaryLinkLabel = 'Open External Link';
      }
      out += safe ?? segment;
    } else if (entity.type === 'bold') {
      out += `**${segment}**`;
    } else if (entity.type === 'italic') {
      out += `*${segment}*`;
    } else if (entity.type === 'code') {
      out += `\`${segment}\``;
    } else if (entity.type === 'pre') {
      out += `\n\`\`\`\n${segment}\n\`\`\`\n`;
    } else {
      out += segment;
    }

    cursor = entity.offset + entity.length;
  }

  out += clean.slice(cursor);

  // Fallback URL scan if Telegram didn't attach entities
  if (!primaryUrl) {
    const urlMatch = clean.match(/https?:\/\/[^\s<>()]+/i);
    if (urlMatch) {
      primaryUrl = sanitiseTelegramUrl(urlMatch[0]);
      if (primaryUrl) {
        primaryLinkLabel = 'Open External Link';
      }
    }
  }

  return {
    formatted: out.trim(),
    primaryUrl,
    primaryLinkLabel,
  };
}

function selectSafeImageUrl(msg: TelegramChannelMessage): string | null {
  let chosenFileId: string | null = null;

  if (msg.photo && msg.photo.length > 0) {
    const eligible = msg.photo
      .filter(
        (p) =>
          TELEGRAM_FILE_ID_RE.test(p.file_id) &&
          (p.file_size === undefined || p.file_size <= MAX_TELEGRAM_IMAGE_BYTES),
      )
      .sort((a, b) => b.width * b.height - a.width * a.height);
    chosenFileId = eligible[0]?.file_id ?? null;
  } else if (msg.document) {
    const mime = msg.document.mime_type?.toLowerCase() ?? '';
    const sizeOk =
      msg.document.file_size === undefined ||
      msg.document.file_size <= MAX_TELEGRAM_IMAGE_BYTES;
    if (
      ALLOWED_IMAGE_MIME_TYPES.has(mime) &&
      sizeOk &&
      TELEGRAM_FILE_ID_RE.test(msg.document.file_id)
    ) {
      chosenFileId = msg.document.file_id;
    }
  } else {
    const thumb =
      msg.video?.thumbnail ??
      msg.video?.thumb ??
      msg.animation?.thumbnail ??
      msg.animation?.thumb;
    if (
      thumb &&
      TELEGRAM_FILE_ID_RE.test(thumb.file_id) &&
      (thumb.file_size === undefined || thumb.file_size <= MAX_TELEGRAM_IMAGE_BYTES)
    ) {
      chosenFileId = thumb.file_id;
    }
  }

  if (!chosenFileId) return null;
  return `/api/media/telegram/${encodeURIComponent(chosenFileId)}`;
}

function stripMarkdownForPlainLine(line: string): string {
  return line
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#+\s*/, '')
    .trim();
}

export interface ParsedTelegramPost {
  title: string;
  category: 'Event' | 'News';
  summary: string;
  content: string;
  imageUrl: string | null;
  externalUrl: string | null;
  externalLinkLabel: string | null;
  createdAt: string;
  updatedAt: string;
  eventTs: number;
}

export function parseTelegramMessageToPost(msg: TelegramChannelMessage): ParsedTelegramPost {
  const isCaption = msg.text === undefined && msg.caption !== undefined;
  const rawText = (msg.text ?? msg.caption ?? '').trim();
  const entities = isCaption ? msg.caption_entities : msg.entities;

  const { formatted, primaryUrl, primaryLinkLabel } = formatTextWithEntities(rawText, entities);
  const imageUrl = selectSafeImageUrl(msg);

  const lines = formatted
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const firstPlainLine = lines[0] ? stripMarkdownForPlainLine(lines[0]) : '';
  const fallbackTitle = imageUrl
    ? 'Telegram Channel Media Update'
    : 'Telegram Channel Update';
  const title = (firstPlainLine || fallbackTitle).slice(0, 200);

  const summarySource =
    lines.length > 1
      ? stripMarkdownForPlainLine(lines.slice(1).join(' '))
      : firstPlainLine;
  const summary = (summarySource || title).slice(0, 500);

  const content = formatted || title;
  const category: 'Event' | 'News' = /(?:^|\s)#event\b/i.test(rawText) ? 'Event' : 'News';

  const createdMs = msg.date > 0 ? msg.date * 1000 : Date.now();
  const eventTs = msg.edit_date && msg.edit_date > 0 ? msg.edit_date : msg.date;
  const updatedMs = eventTs > 0 ? eventTs * 1000 : createdMs;

  return {
    title,
    category,
    summary,
    content,
    imageUrl,
    externalUrl: primaryUrl,
    externalLinkLabel: primaryLinkLabel,
    createdAt: new Date(createdMs).toISOString(),
    updatedAt: new Date(updatedMs).toISOString(),
    eventTs,
  };
}

// ─── DB Persistence & Idempotency ─────────────────────────────────────────────

interface ExistingPostRow {
  id: string;
  status: 'draft' | 'published' | 'deleted';
  telegram_update_id: number | null;
  telegram_event_ts: number | null;
}

export type TelegramWebhookAction =
  | 'created'
  | 'created_from_edit'
  | 'updated'
  | 'deleted'
  | 'duplicate_ignored'
  | 'stale_ignored'
  | 'deleted_tombstone_ignored';

export type TelegramProcessResult =
  | {
      ok: true;
      action: TelegramWebhookAction;
      postId: string | null;
    }
  | {
      ok: false;
      statusCode: 400 | 403;
      error: string;
    };

export function processTelegramWebhookUpdate(
  update: TelegramUpdate,
  allowedChannelId: string,
): TelegramProcessResult {
  const db = getDb();

  // Reject any non-channel user messages or callbacks explicitly
  if (
    update.message !== undefined ||
    update.edited_message !== undefined ||
    update.callback_query !== undefined
  ) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Only authorized channel posts are accepted; arbitrary user messages are rejected.',
    };
  }

  const eventKind = update.channel_post
    ? 'channel_post'
    : update.edited_channel_post
      ? 'edited_channel_post'
      : update.deleted_channel_post
        ? 'deleted_channel_post'
        : update.deleted_channel_posts
          ? 'deleted_channel_posts'
          : null;

  if (!eventKind) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Unsupported Telegram update type. Only channel posts are accepted.',
    };
  }

  // Extract chat and validate authorization before mutating DB
  const rawChat =
    update.channel_post?.chat ??
    update.edited_channel_post?.chat ??
    update.deleted_channel_post?.chat ??
    update.deleted_channel_posts?.chat;

  if (!rawChat) {
    return { ok: false, statusCode: 400, error: 'Missing Telegram chat metadata.' };
  }

  if (
    (eventKind === 'channel_post' || eventKind === 'edited_channel_post') &&
    rawChat.type !== 'channel'
  ) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Only Telegram channel posts are accepted.',
    };
  }
  if (rawChat.type && rawChat.type !== 'channel') {
    return {
      ok: false,
      statusCode: 403,
      error: 'Only Telegram channel updates are accepted.',
    };
  }

  const chatId = String(rawChat.id);
  if (chatId !== allowedChannelId) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Unauthorized Telegram channel.',
    };
  }

  // Idempotency check by update_id
  const seenUpdate = db
    .prepare('SELECT update_id FROM telegram_updates WHERE update_id = ?')
    .get(update.update_id) as { update_id: number } | undefined;

  if (seenUpdate) {
    return { ok: true, action: 'duplicate_ignored', postId: null };
  }

  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    // Re-check inside transaction for concurrency safety
    const alreadyInTx = db
      .prepare('SELECT update_id FROM telegram_updates WHERE update_id = ?')
      .get(update.update_id) as { update_id: number } | undefined;
    if (alreadyInTx) {
      db.exec('COMMIT;');
      return { ok: true, action: 'duplicate_ignored', postId: null };
    }

    const firstMsgId =
      update.channel_post?.message_id ??
      update.edited_channel_post?.message_id ??
      update.deleted_channel_post?.message_id ??
      update.deleted_channel_posts?.message_ids[0] ??
      null;

    db.prepare(
      `INSERT INTO telegram_updates (update_id, chat_id, message_id, event_type, processed_at)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(update.update_id, chatId, firstMsgId, eventKind, nowIso);

    if (eventKind === 'channel_post' && update.channel_post) {
      const msg = update.channel_post;
      const parsed = parseTelegramMessageToPost(msg);
      const existing = db
        .prepare(
          `SELECT id, status, telegram_update_id, telegram_event_ts
           FROM posts
           WHERE telegram_chat_id = ? AND telegram_message_id = ?`,
        )
        .get(chatId, msg.message_id) as ExistingPostRow | undefined;

      if (existing) {
        if (existing.status === 'deleted') {
          db.exec('COMMIT;');
          return { ok: true, action: 'deleted_tombstone_ignored', postId: existing.id };
        }
        const existingTs = existing.telegram_event_ts ?? 0;
        const existingUpdateId = existing.telegram_update_id ?? -1;
        if (
          parsed.eventTs < existingTs ||
          (parsed.eventTs === existingTs && update.update_id <= existingUpdateId) ||
          parsed.eventTs === existingTs
        ) {
          db.exec('COMMIT;');
          return { ok: true, action: 'duplicate_ignored', postId: existing.id };
        }
        db.exec('COMMIT;');
        return { ok: true, action: 'duplicate_ignored', postId: existing.id };
      }

      const id = `post-tg-${randomBytes(6).toString('hex')}`;
      db.prepare(
        `INSERT INTO posts (
          id, title, category, summary, content, image_url, external_url,
          external_link_label, event_date, status, source,
          telegram_chat_id, telegram_message_id, telegram_update_id, telegram_event_ts,
          deleted_at, created_at, updated_at, published_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 'telegram', ?, ?, ?, ?, NULL, ?, ?, ?)`,
      ).run(
        id,
        parsed.title,
        parsed.category,
        parsed.summary,
        parsed.content,
        parsed.imageUrl,
        parsed.externalUrl,
        parsed.externalLinkLabel,
        null,
        chatId,
        msg.message_id,
        update.update_id,
        parsed.eventTs,
        parsed.createdAt,
        parsed.updatedAt,
        parsed.createdAt,
      );

      db.exec('COMMIT;');
      return { ok: true, action: 'created', postId: id };
    }

    if (eventKind === 'edited_channel_post' && update.edited_channel_post) {
      const msg = update.edited_channel_post;
      const parsed = parseTelegramMessageToPost(msg);
      const existing = db
        .prepare(
          `SELECT id, status, telegram_update_id, telegram_event_ts
           FROM posts
           WHERE telegram_chat_id = ? AND telegram_message_id = ?`,
        )
        .get(chatId, msg.message_id) as ExistingPostRow | undefined;

      if (!existing) {
        // Out-of-order edit arrived before initial channel_post -> create immediately
        const id = `post-tg-${randomBytes(6).toString('hex')}`;
        db.prepare(
          `INSERT INTO posts (
            id, title, category, summary, content, image_url, external_url,
            external_link_label, event_date, status, source,
            telegram_chat_id, telegram_message_id, telegram_update_id, telegram_event_ts,
            deleted_at, created_at, updated_at, published_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 'telegram', ?, ?, ?, ?, NULL, ?, ?, ?)`,
        ).run(
          id,
          parsed.title,
          parsed.category,
          parsed.summary,
          parsed.content,
          parsed.imageUrl,
          parsed.externalUrl,
          parsed.externalLinkLabel,
          null,
          chatId,
          msg.message_id,
          update.update_id,
          parsed.eventTs,
          parsed.createdAt,
          parsed.updatedAt,
          parsed.createdAt,
        );
        db.exec('COMMIT;');
        return { ok: true, action: 'created_from_edit', postId: id };
      }

      if (existing.status === 'deleted') {
        db.exec('COMMIT;');
        return { ok: true, action: 'deleted_tombstone_ignored', postId: existing.id };
      }

      const existingTs = existing.telegram_event_ts ?? 0;
      const existingUpdateId = existing.telegram_update_id ?? -1;
      if (
        parsed.eventTs < existingTs ||
        (parsed.eventTs === existingTs && update.update_id <= existingUpdateId)
      ) {
        db.exec('COMMIT;');
        return { ok: true, action: 'stale_ignored', postId: existing.id };
      }

      db.prepare(
        `UPDATE posts SET
          title               = ?,
          category            = ?,
          summary             = ?,
          content             = ?,
          image_url           = ?,
          external_url        = ?,
          external_link_label = ?,
          telegram_update_id  = ?,
          telegram_event_ts   = ?,
          updated_at          = ?
        WHERE id = ?`,
      ).run(
        parsed.title,
        parsed.category,
        parsed.summary,
        parsed.content,
        parsed.imageUrl,
        parsed.externalUrl,
        parsed.externalLinkLabel,
        update.update_id,
        parsed.eventTs,
        parsed.updatedAt,
        existing.id,
      );

      db.exec('COMMIT;');
      return { ok: true, action: 'updated', postId: existing.id };
    }

    // Deleted channel post (single or batch)
    const messageIds = update.deleted_channel_post
      ? [update.deleted_channel_post.message_id]
      : (update.deleted_channel_posts?.message_ids ?? []);
    const delDate =
      update.deleted_channel_post?.date ??
      update.deleted_channel_posts?.date ??
      Math.floor(Date.now() / 1000);
    const delIso = new Date(delDate * 1000).toISOString();

    let lastPostId: string | null = null;

    for (const msgId of messageIds) {
      const existing = db
        .prepare(
          `SELECT id, telegram_event_ts
           FROM posts
           WHERE telegram_chat_id = ? AND telegram_message_id = ?`,
        )
        .get(chatId, msgId) as { id: string; telegram_event_ts: number | null } | undefined;

      if (existing) {
        const nextTs = Math.max(existing.telegram_event_ts ?? 0, delDate);
        db.prepare(
          `UPDATE posts SET
            status             = 'deleted',
            deleted_at         = ?,
            updated_at         = ?,
            telegram_update_id = ?,
            telegram_event_ts  = ?
          WHERE id = ?`,
        ).run(delIso, delIso, update.update_id, nextTs, existing.id);
        lastPostId = existing.id;
      } else {
        // Tombstone so a delayed channel_post cannot resurrect a deleted message
        const id = `post-tg-${randomBytes(6).toString('hex')}`;
        db.prepare(
          `INSERT INTO posts (
            id, title, category, summary, content, status, source,
            telegram_chat_id, telegram_message_id, telegram_update_id, telegram_event_ts,
            deleted_at, created_at, updated_at, published_at
          ) VALUES (?, '[Deleted Telegram Post]', 'News', '', '', 'deleted', 'telegram', ?, ?, ?, ?, ?, ?, ?, NULL)`,
        ).run(id, chatId, msgId, update.update_id, delDate, delIso, delIso, delIso);
        lastPostId = id;
      }
    }

    db.exec('COMMIT;');
    return { ok: true, action: 'deleted', postId: lastPostId };
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

// ─── Sync Logging & Admin Status ─────────────────────────────────────────────

export interface TelegramSyncLogRow {
  id: number;
  update_id: number | null;
  chat_id: string | null;
  message_id: number | null;
  event_type: string;
  outcome: string;
  detail: string | null;
  created_at: string;
}

export interface TelegramSyncStatus {
  webhookConfigured: boolean;
  allowedChannelConfigured: boolean;
  mediaProxyConfigured: boolean;
  totalTelegramPosts: number;
  publishedTelegramPosts: number;
  deletedTelegramPosts: number;
  lastSyncAt: string | null;
  recentLogs: TelegramSyncLogRow[];
}

export function recordTelegramSyncLog(entry: {
  updateId?: number | null;
  chatId?: string | null;
  messageId?: number | null;
  eventType: string;
  outcome: 'success' | 'ignored' | 'rejected' | 'error';
  detail?: string | null;
}): void {
  try {
    const db = getDb();
    const safeDetail = entry.detail ? entry.detail.slice(0, 240) : null;
    db.prepare(
      `INSERT INTO telegram_sync_logs (update_id, chat_id, message_id, event_type, outcome, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      entry.updateId ?? null,
      entry.chatId ?? null,
      entry.messageId ?? null,
      entry.eventType.slice(0, 64),
      entry.outcome,
      safeDetail,
      new Date().toISOString(),
    );
  } catch {
    // Logging must never crash webhook processing
  }
}

export function getTelegramSyncStatus(cfg: {
  TELEGRAM_WEBHOOK_SECRET: string;
  TELEGRAM_ALLOWED_CHANNEL_ID: string;
  TELEGRAM_BOT_TOKEN: string;
}): TelegramSyncStatus {
  const db = getDb();
  const counts = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published,
         SUM(CASE WHEN status = 'deleted' THEN 1 ELSE 0 END) AS deleted
       FROM posts
       WHERE source = 'telegram'`,
    )
    .get() as { total: number; published: number | null; deleted: number | null };

  const lastRow = db
    .prepare(`SELECT processed_at FROM telegram_updates ORDER BY processed_at DESC LIMIT 1`)
    .get() as { processed_at: string } | undefined;

  const recentLogs = db
    .prepare(
      `SELECT id, update_id, chat_id, message_id, event_type, outcome, detail, created_at
       FROM telegram_sync_logs
       ORDER BY id DESC
       LIMIT 25`,
    )
    .all() as unknown as TelegramSyncLogRow[];

  return {
    webhookConfigured: Boolean(cfg.TELEGRAM_WEBHOOK_SECRET),
    allowedChannelConfigured: Boolean(cfg.TELEGRAM_ALLOWED_CHANNEL_ID),
    mediaProxyConfigured: Boolean(cfg.TELEGRAM_BOT_TOKEN),
    totalTelegramPosts: counts.total ?? 0,
    publishedTelegramPosts: counts.published ?? 0,
    deletedTelegramPosts: counts.deleted ?? 0,
    lastSyncAt: lastRow?.processed_at ?? null,
    recentLogs,
  };
}
