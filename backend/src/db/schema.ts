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
      is_admin         INTEGER NOT NULL DEFAULT 0,
      created_at       INTEGER NOT NULL,
      expires_at       INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS posts (
      id                 TEXT    PRIMARY KEY,
      title              TEXT    NOT NULL,
      category           TEXT    NOT NULL CHECK (category IN ('Event','News','Research')),
      summary            TEXT    NOT NULL DEFAULT '',
      content            TEXT    NOT NULL DEFAULT '',
      image_url          TEXT,
      external_url       TEXT,
      external_link_label TEXT,
      event_date         TEXT,
      status             TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
      created_at         TEXT    NOT NULL,
      updated_at         TEXT    NOT NULL,
      published_at       TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_nonces_address ON nonces (address);
    CREATE INDEX IF NOT EXISTS idx_nonces_expires ON nonces (expires_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);
    CREATE INDEX IF NOT EXISTS idx_posts_status ON posts (status);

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

    CREATE TABLE IF NOT EXISTS research (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      slug              TEXT    NOT NULL UNIQUE,
      title             TEXT    NOT NULL,
      project_name      TEXT    NOT NULL,
      overview          TEXT    NOT NULL,
      utility           TEXT,
      token_info        TEXT,
      ecosystem         TEXT,
      risks             TEXT    NOT NULL,
      source_links      TEXT,
      last_updated      TEXT    NOT NULL,
      uncertainty_label TEXT    NOT NULL DEFAULT 'Unknown' CHECK (uncertainty_label IN ('Fact', 'Estimate', 'Unknown')),
      status            TEXT    NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
      requires_agent_id INTEGER NOT NULL DEFAULT 1,
      created_at        INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at        INTEGER NOT NULL DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_research_status ON research (status);
    CREATE INDEX IF NOT EXISTS idx_research_slug   ON research (slug);
  `);

  migrateResearchSchema(db);
  seedPostsIfEmpty(db);
  seedResearchIfEmpty(db);
}

/**
 * Safely adds columns introduced after Phase 5 P3 to an existing SQLite DB
 * without dropping tables or losing user-created content.
 */
function migrateResearchSchema(db: DatabaseSync): void {
  const cols = db.prepare(`PRAGMA table_info(research)`).all() as { name: string }[];
  const hasUncertaintyLabel = cols.some((c) => c.name === 'uncertainty_label');
  if (!hasUncertaintyLabel) {
    db.exec(`
      ALTER TABLE research
      ADD COLUMN uncertainty_label TEXT NOT NULL DEFAULT 'Unknown'
      CHECK (uncertainty_label IN ('Fact', 'Estimate', 'Unknown'));
    `);
  }
  const hasRequiresAgentId = cols.some((c) => c.name === 'requires_agent_id');
  if (!hasRequiresAgentId) {
    db.exec(`
      ALTER TABLE research
      ADD COLUMN requires_agent_id INTEGER NOT NULL DEFAULT 1;
    `);
  }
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
      content: `# What is Agent ID?\n\nAgent ID is a **soulbound ERC-721 token** issued by SPACE ID on BNB Chain. It gives every holder a unique \`.ai\` handle.\n\n## Key Properties\n- **Soulbound:** Cannot be transferred after minting\n- **Free to mint:** No purchase required\n- **On-chain verifiable:** Anyone can verify ownership via the HandleRegistry contract\n\n## How Crypto Forever Uses Agent ID\n\nConnect your wallet and verify your Agent ID to unlock the **Premium Events & News** section. Your handle is verified live from the BNB Chain contract — no centralised database, no passwords.`,
      image_url: null,
      external_url: null,
      external_link_label: null,
      event_date: null,
      status: 'published',
      published_at: now,
    },
    {
      id: 'post-seed-3',
      title: 'DeFi Research: BNB Chain Ecosystem Overview',
      category: 'Research',
      summary: 'A deep dive into the BNB Chain DeFi ecosystem and key protocols.',
      content: `# BNB Chain DeFi Ecosystem Overview\n\nBNB Chain remains one of the highest-throughput EVM-compatible blockchains, with average block times of ~3 seconds and fees well under $0.01.\n\n## Key Protocols\n- **PancakeSwap v3** — Leading DEX on BNB Chain\n- **Venus Protocol** — Lending and borrowing\n- **BNB Greenfield** — Decentralised storage\n\n## Agent ID Integration Opportunities\n\nAgent ID enables protocol-level identity without centralised KYC. Protocols can gate governance, rewards, or analytics dashboards to verified Agent ID holders.`,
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

/**
 * Idempotent sample research seed so the Research section is useful on first launch.
 * Clearly marked as sample/demo material; never overwrites user-created content.
 */
export function seedResearchIfEmpty(db: DatabaseSync): void {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM research').get() as { cnt: number };
  if (count.cnt > 0) return;

  db.prepare(`
    INSERT INTO research (
      slug, title, project_name, overview, utility, token_info, ecosystem,
      risks, source_links, last_updated, uncertainty_label, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'sample-bnb-agent-id-overview',
    '[Sample] BNB Chain Agent ID — Identity Layer Overview',
    'BNB Chain Agent ID (Sample Briefing)',
    '[Sample / Demo Material] This sample briefing demonstrates the structured Crypto Forever research format. BNB Chain Agent ID is an on-chain identity naming system (name.ai) implemented via a HandleRegistry smart contract on BNB Smart Chain. Crypto Forever reads balanceOf and handleOf in read-only mode to verify membership.',
    '[Sample] Used for human-readable wallet identity and read-only membership gating in dApps without centralized passwords or email accounts.',
    JSON.stringify({ symbol: 'BNB', chain: 'BNB Smart Chain (Chain ID 56)' }),
    '[Sample] Integrates with BNB Smart Chain wallets and SPACE ID identity tooling. No price predictions or financial projections are included.',
    '[Sample] Smart contract dependency, RPC availability risk (Crypto Forever fails closed if RPC is unreachable), and standard Web3 wallet security risks. This sample is informational only and is not financial advice.',
    JSON.stringify([
      { label: 'BNB Chain Official Docs', url: 'https://docs.bnbchain.org' },
      { label: 'SPACE ID Docs', url: 'https://docs.space.id' },
    ]),
    '2026-11-26',
    'Fact',
    'published',
  );
}
