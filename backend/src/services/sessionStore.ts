/**
 * services/sessionStore.ts
 *
 * Creates and validates server-side sessions backed by SQLite.
 * Session IDs are 128-bit random tokens stored in HttpOnly cookies.
 */
import { randomBytes } from 'node:crypto';
import { loadEnv } from '../config/env.js';
import { getDb } from '../db/schema.js';

export interface SessionData {
  id: string;
  address: string;
  agentIdHandle: string | null;
  isAdmin: boolean;
  createdAt: Date;
  expiresAt: Date;
}

interface SessionRow {
  id: string;
  address: string;
  agent_id_handle: string | null;
  is_admin: number;
  created_at: number;
  expires_at: number;
}

function ttlMs(): number {
  const cfg = loadEnv();
  return cfg.SESSION_TTL_HOURS * 3_600_000;
}

export function createSession(
  address: string,
  agentIdHandle: string | null,
  isAdmin: boolean,
): SessionData {
  const db = getDb();
  const id = randomBytes(16).toString('hex');
  const createdAt = Date.now();
  const expiresAt = createdAt + ttlMs();

  db.prepare(
    `INSERT INTO sessions (id, address, agent_id_handle, is_admin, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, address.toLowerCase(), agentIdHandle, isAdmin ? 1 : 0, createdAt, expiresAt);

  return {
    id,
    address: address.toLowerCase(),
    agentIdHandle,
    isAdmin,
    createdAt: new Date(createdAt),
    expiresAt: new Date(expiresAt),
  };
}

export function getSession(sessionId: string): SessionData | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId) as SessionRow | undefined;

  if (!row) return null;
  if (row.expires_at < Date.now()) {
    // Lazily delete expired session
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    return null;
  }

  return {
    id: row.id,
    address: row.address,
    agentIdHandle: row.agent_id_handle ?? null,
    isAdmin: row.is_admin === 1,
    createdAt: new Date(row.created_at),
    expiresAt: new Date(row.expires_at),
  };
}

export function deleteSession(sessionId: string): void {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
}

/** Purge all sessions expired before `now` (periodic housekeeping). */
export function purgeExpiredSessions(): void {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
}
