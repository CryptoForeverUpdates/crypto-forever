/**
 * db/schema.ts
 * SQLite database schema setup using the built-in node:sqlite module (Node 22+).
 * No external native dependencies required.
 */
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

let _db: DatabaseSync | null = null;

export function getDb(dbPath?: string): DatabaseSync {
  if (_db) return _db;

  const resolvedPath = dbPath ?? path.resolve(process.cwd(), 'data', 'crypto_forever.db');

  // Ensure the data directory exists
  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  _db = new DatabaseSync(resolvedPath);
  createTables(_db);
  return _db;
}

/** For test isolation only — resets the singleton. */
export function _resetDbForTest(): void {
  _db?.close();
  _db = null;
}

export function createTables(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS nonces (
      id         TEXT    PRIMARY KEY,
      address    TEXT    NOT NULL,
      nonce      TEXT    NOT NULL UNIQUE,
      issued_at  INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used       INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id               TEXT    PRIMARY KEY,
      address          TEXT    NOT NULL,
      agent_id_handle  TEXT,
      agent_id_status  TEXT    NOT NULL DEFAULT 'unverified',
      is_admin         INTEGER NOT NULL DEFAULT 0,
      created_at       INTEGER NOT NULL,
      expires_at       INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS posts (
      id                  TEXT    PRIMARY KEY,
      title               TEXT    NOT NULL,
      category            TEXT    NOT NULL CHECK (category IN ('Event','News')),
      summary             TEXT    NOT NULL DEFAULT '',
      content             TEXT    NOT NULL DEFAULT '',
      image_url           TEXT,
      external_url        TEXT,
      external_link_label TEXT,
      event_date          TEXT,
      status              TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','deleted')),
      source              TEXT    NOT NULL DEFAULT 'admin' CHECK (source IN ('admin','telegram')),
      telegram_chat_id    TEXT,
      telegram_message_id INTEGER,
      telegram_update_id  INTEGER,
      telegram_event_ts   INTEGER,
      deleted_at          TEXT,
      created_at          TEXT    NOT NULL,
      updated_at          TEXT    NOT NULL,
      published_at        TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_nonces_address ON nonces (address);
    CREATE INDEX IF NOT EXISTS idx_nonces_expires ON nonces (expires_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);
    CREATE INDEX IF NOT EXISTS idx_posts_status ON posts (status);

    CREATE TABLE IF NOT EXISTS telegram_updates (
      update_id    INTEGER PRIMARY KEY,
      chat_id      TEXT    NOT NULL,
      message_id   INTEGER,
      event_type   TEXT    NOT NULL,
      processed_at TEXT    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telegram_sync_logs (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      update_id  INTEGER,
      chat_id    TEXT,
      message_id INTEGER,
      event_type TEXT    NOT NULL,
      outcome    TEXT    NOT NULL,
      detail     TEXT,
      created_at TEXT    NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_telegram_sync_logs_created ON telegram_sync_logs (created_at DESC);

    CREATE TABLE IF NOT EXISTS watchlists (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      address     TEXT    NOT NULL,
      coin_id     TEXT    NOT NULL,
      coin_symbol TEXT    NOT NULL,
      coin_name   TEXT    NOT NULL,
      added_at    INTEGER NOT NULL DEFAULT (unixepoch()),
      UNIQUE(address, coin_id)
    );
    CREATE INDEX IF NOT EXISTS idx_watchlists_address ON watchlists (address);

    CREATE TABLE IF NOT EXISTS site_settings (
      key        TEXT PRIMARY KEY,
      value      TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  migrateSessionsSchema(db);
  migratePostsSchema(db);
  seedPostsIfEmpty(db);
  seedSiteSettingsIfEmpty(db);
}

/**
 * Safely adds columns introduced after initial schema to an existing SQLite DB
 * without dropping tables or losing existing sessions.
 */
function migrateSessionsSchema(db: DatabaseSync): void {
  const cols = db.prepare(`PRAGMA table_info(sessions)`).all() as { name: string }[];
  const hasAgentIdStatus = cols.some((c) => c.name === 'agent_id_status');
  if (!hasAgentIdStatus) {
    db.exec(`
      ALTER TABLE sessions
      ADD COLUMN agent_id_status TEXT NOT NULL DEFAULT 'unverified';
    `);
  }
}

/**
 * Safely upgrades legacy `posts` tables (which lacked `'deleted'` status or
 * Telegram CMS columns) without losing existing posts.
 */
function migratePostsSchema(db: DatabaseSync): void {
  const cols = db.prepare(`PRAGMA table_info(posts)`).all() as { name: string }[];
  const hasTelegramColumns = cols.some((c) => c.name === 'telegram_chat_id');

  const tableRow = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'posts'`)
    .get() as { sql: string } | undefined;
  const supportsDeletedStatus = Boolean(tableRow?.sql?.includes("'deleted'"));

  if (!hasTelegramColumns || !supportsDeletedStatus) {
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE posts_migrated (
        id                  TEXT    PRIMARY KEY,
        title               TEXT    NOT NULL,
        category            TEXT    NOT NULL CHECK (category IN ('Event','News')),
        summary             TEXT    NOT NULL DEFAULT '',
        content             TEXT    NOT NULL DEFAULT '',
        image_url           TEXT,
        external_url        TEXT,
        external_link_label TEXT,
        event_date          TEXT,
        status              TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','deleted')),
        source              TEXT    NOT NULL DEFAULT 'admin' CHECK (source IN ('admin','telegram')),
        telegram_chat_id    TEXT,
        telegram_message_id INTEGER,
        telegram_update_id  INTEGER,
        telegram_event_ts   INTEGER,
        deleted_at          TEXT,
        created_at          TEXT    NOT NULL,
        updated_at          TEXT    NOT NULL,
        published_at        TEXT
      );
      INSERT INTO posts_migrated (
        id, title, category, summary, content, image_url, external_url,
        external_link_label, event_date, status, created_at, updated_at, published_at
      )
      SELECT
        id,
        title,
        CASE WHEN category IN ('Event','News') THEN category ELSE 'News' END,
        summary, content, image_url, external_url,
        external_link_label, event_date, status, created_at, updated_at, published_at
      FROM posts;
      DROP TABLE posts;
      ALTER TABLE posts_migrated RENAME TO posts;
      CREATE INDEX IF NOT EXISTS idx_posts_status ON posts (status);
      COMMIT;
    `);
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_posts_telegram_source
      ON posts (telegram_chat_id, telegram_message_id)
      WHERE telegram_chat_id IS NOT NULL AND telegram_message_id IS NOT NULL;
  `);
}

function seedPostsIfEmpty(db: DatabaseSync): void {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM posts').get() as { cnt: number };
  if (count.cnt > 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO posts (id, title, category, summary, content, image_url, external_url, external_link_label, event_date, status, created_at, updated_at, published_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seeds = [
    {
      id: 'post-seed-1',
      title: 'BNB Chain Agent ID Hackathon 2026',
      category: 'Event',
      summary: 'Binance Wallet × BNB Chain Agent ID Hackathon — 60,000 USDC in prizes.',
      content: `# BNB Chain Agent ID Hackathon 2026\n\nThe Binance Wallet × BNB Chain Agent ID Hackathon offers 60,000 USDC in total prizes.\n\n## Prize Tracks\n- **Ecosystem Pioneer Award:** 29,000 USDC (on-chain interaction metrics)\n- **Innovation Award:** 29,000 USDC (judged)\n- **Community Award:** 2,000 USDC (X posts)\n\n## Key Dates\n- Submission Period: November 18 – December 9, 2026\n\nAgent ID holders can verify their identity on-chain and unlock exclusive Crypto Forever features.`,
      image_url: null,
      external_url: 'https://www.binance.com/en/support/announcement/detail/95f5dbe0ea674a48a739b59e046648bf',
      external_link_label: 'Official Announcement',
      event_date: '2026-12-09',
      status: 'published',
      published_at: now,
    },
    {
      id: 'post-seed-2',
      title: 'What is Agent ID? Your On-Chain Identity on BNB Chain',
      category: 'News',
      summary: 'Agent ID is a soulbound NFT that gives you a unique .ai handle on BNB Chain.',
      content: `# What is Agent ID?\n\nAgent ID is a **soulbound ERC-721 token** issued by SPACE ID on BNB Chain. It gives every holder a unique \`.ai\` handle.\n\n## Key Properties\n- **Soulbound:** Cannot be transferred after minting\n- **Free to mint:** No purchase required\n- **On-chain verifiable:** Anyone can verify ownership via the HandleRegistry contract\n\n## How Crypto Forever Uses Agent ID\n\nConnect your wallet and verify your Agent ID via gasless SIWE authentication. Your handle is verified live from the BNB Chain contract — no centralised database, no passwords, and no fees.`,
      image_url: null,
      external_url: null,
      external_link_label: null,
      event_date: null,
      status: 'published',
      published_at: now,
    },
  ] as const;

  for (const s of seeds) {
    insert.run(
      s.id, s.title, s.category, s.summary, s.content,
      s.image_url, s.external_url, s.external_link_label,
      s.event_date, s.status, now, now, s.published_at,
    );
  }
}

export function seedSiteSettingsIfEmpty(db: DatabaseSync): void {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM site_settings').get() as { cnt: number };
  if (count.cnt > 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)`,
  );
  const defaults: [string, string][] = [
    ['market_page_size', '50'],
    ['market_show_gainers_losers', 'true'],
    ['market_show_sparklines', 'true'],
    ['hero_title', 'Discover Crypto Intelligence with Agent ID'],
    ['hero_subtitle', 'Access curated Crypto Events and the latest Crypto News through verified Agent ID membership.'],
    ['announcement_text', ''],
  ];
  for (const [key, value] of defaults) {
    insert.run(key, value, now);
  }
}
