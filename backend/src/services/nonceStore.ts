/**
 * services/nonceStore.ts
 *
 * Generates and validates single-use, time-limited SIWE nonces.
 * Stored in SQLite. Nonces expire after 5 minutes and cannot be reused.
 */
import { randomBytes } from 'node:crypto';
import { getDb } from '../db/schema.js';

const NONCE_TTL_MS = 5 * 60 * 1_000; // 5 minutes

interface NonceRow {
  id: string;
  address: string;
  nonce: string;
  issued_at: number;
  expires_at: number;
  used: number;
}

/** Generate a fresh 16-byte hex nonce for `address` and persist it. */
export function generateNonce(address: string): { nonce: string; issuedAt: Date; expiresAt: Date } {
  const db = getDb();
  const id = randomBytes(16).toString('hex');
  const nonce = randomBytes(16).toString('hex');
  const issuedAt = Date.now();
  const expiresAt = issuedAt + NONCE_TTL_MS;
  const normalised = address.toLowerCase();

  // Purge old nonces for this address first (housekeeping)
  db.prepare('DELETE FROM nonces WHERE address = ? AND (expires_at < ? OR used = 1)').run(normalised, Date.now());

  db.prepare(
    'INSERT INTO nonces (id, address, nonce, issued_at, expires_at, used) VALUES (?, ?, ?, ?, ?, 0)',
  ).run(id, normalised, nonce, issuedAt, expiresAt);

  return { nonce, issuedAt: new Date(issuedAt), expiresAt: new Date(expiresAt) };
}

/**
 * Validate `nonce` for `address` — it must exist, not be expired, and not be used.
 * On success, atomically marks it as used (prevents replay attacks).
 * Throws a descriptive error on any failure.
 */
export function consumeNonce(address: string, nonce: string): void {
  const db = getDb();
  const normalised = address.toLowerCase();
  const now = Date.now();

  const row = db
    .prepare('SELECT * FROM nonces WHERE address = ? AND nonce = ?')
    .get(normalised, nonce) as NonceRow | undefined;

  if (!row) {
    throw new Error('Nonce not found or does not belong to this address.');
  }
  if (row.used === 1) {
    throw new Error('Nonce has already been used (replay attack prevented).');
  }
  if (row.expires_at < now) {
    throw new Error('Nonce has expired. Please request a new one.');
  }

  // Atomically mark as used
  const result = db.prepare('UPDATE nonces SET used = 1 WHERE id = ? AND used = 0').run(row.id);
  if (result.changes === 0) {
    // Another concurrent request already consumed it
    throw new Error('Nonce has already been used (concurrent request).');
  }
}
