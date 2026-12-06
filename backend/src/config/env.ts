/**
 * Environment configuration loader.
 * Validates and exports all required env vars with safe defaults.
 * Call loadEnv() once at startup before anything else.
 */
import { config as loadDotenv } from 'dotenv';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

export interface AppConfig {
  PORT: number;
  HOST: string;
  SQLITE_DB_PATH: string;
  CORS_ORIGINS: string[];
  SIWE_DOMAIN: string;
  SIWE_URI: string;
  SIWE_CHAIN_ID: number;
  BSC_RPC_URL: string;
  AGENT_ID_REGISTRY_ADDRESS: `0x${string}`;
  PARTICIPATING_CONTRACTS: `0x${string}`[];
  AGENT_ID_ACTIVITY_LOOKBACK_BLOCKS: number;
  ADMIN_ADDRESSES: Set<string>;
  SESSION_TTL_HOURS: number;
  COOKIE_SECRET: string;
  COOKIE_SECURE: boolean;
  COOKIE_SAME_SITE: 'lax' | 'strict' | 'none';
  NODE_ENV: string;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  TELEGRAM_ALLOWED_CHANNEL_ID: string;
}

let _config: AppConfig | null = null;

export function loadEnv(): AppConfig {
  if (_config) return _config;

  // Load .env file if present (dev convenience; prod sets vars in environment)
  loadDotenv({ path: path.resolve(process.cwd(), '.env'), override: false });

  const adminRaw = process.env['ADMIN_ADDRESSES'] ?? '';
  const adminSet = new Set<string>(
    adminRaw
      .split(',')
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean),
  );

  const corsRaw = process.env['CORS_ORIGINS'] ?? 'http://localhost:5173,http://localhost:4173';
  const corsOrigins = corsRaw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const nodeEnv = process.env['NODE_ENV'] ?? 'development';
  const rawCookieSecret = process.env['COOKIE_SECRET']?.trim() ?? '';

  if (nodeEnv === 'production' && rawCookieSecret.length < 64) {
    throw new Error(
      '[config] FATAL: COOKIE_SECRET must be set (minimum 64 characters) in production. ' +
      'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
    );
  }

  let cookieSecret = rawCookieSecret;
  if (!cookieSecret) {
    cookieSecret = randomBytes(32).toString('hex');
    if (nodeEnv === 'development') {
      console.warn(
        '[config] WARNING: COOKIE_SECRET not set — generated an ephemeral secret for this process. Set COOKIE_SECRET in backend/.env.',
      );
    }
  }

  const registryAddress = (
    process.env['AGENT_ID_REGISTRY_ADDRESS'] ?? '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F'
  ) as `0x${string}`;

  const participatingRaw = process.env['PARTICIPATING_CONTRACT_ADDRESSES'] ?? '';
  const participatingContracts = participatingRaw
    .split(',')
    .map((a) => a.trim())
    .filter((a): a is `0x${string}` => /^0x[a-fA-F0-9]{40}$/.test(a));
  if (participatingContracts.length === 0) {
    participatingContracts.push(registryAddress);
  }

  const lookbackRaw = Number(process.env['AGENT_ID_ACTIVITY_LOOKBACK_BLOCKS'] ?? 5000);
  const lookbackBlocks =
    Number.isFinite(lookbackRaw) && lookbackRaw > 0 && lookbackRaw <= 50000
      ? Math.floor(lookbackRaw)
      : 5000;

  _config = {
    PORT: Number(process.env['PORT'] ?? 3001),
    HOST: process.env['HOST'] ?? '0.0.0.0',
    SQLITE_DB_PATH: process.env['SQLITE_DB_PATH'] ?? path.resolve(process.cwd(), 'data', 'crypto_forever.db'),
    CORS_ORIGINS: corsOrigins,
    SIWE_DOMAIN: process.env['SIWE_DOMAIN'] ?? 'localhost',
    SIWE_URI: process.env['SIWE_URI'] ?? 'http://localhost:5173',
    SIWE_CHAIN_ID: Number(process.env['SIWE_CHAIN_ID'] ?? 56),
    // bsc-dataseed.binance.org does not support eth_getLogs; publicnode is used as the
    // default public fallback. Set BSC_RPC_URL in the environment to override.
    BSC_RPC_URL: process.env['BSC_RPC_URL'] ?? 'https://bsc-rpc.publicnode.com',
    AGENT_ID_REGISTRY_ADDRESS: registryAddress,
    PARTICIPATING_CONTRACTS: participatingContracts,
    AGENT_ID_ACTIVITY_LOOKBACK_BLOCKS: lookbackBlocks,
    ADMIN_ADDRESSES: adminSet,
    SESSION_TTL_HOURS: Number(process.env['SESSION_TTL_HOURS'] ?? 24),
    COOKIE_SECRET: cookieSecret,
    COOKIE_SECURE: process.env['COOKIE_SECURE'] === 'true' || nodeEnv === 'production',
    COOKIE_SAME_SITE: (process.env['COOKIE_SAME_SITE'] as AppConfig['COOKIE_SAME_SITE']) ?? 'lax',
    NODE_ENV: nodeEnv,
    TELEGRAM_BOT_TOKEN: process.env['TELEGRAM_BOT_TOKEN']?.trim() ?? '',
    TELEGRAM_WEBHOOK_SECRET: process.env['TELEGRAM_WEBHOOK_SECRET']?.trim() ?? '',
    TELEGRAM_ALLOWED_CHANNEL_ID: process.env['TELEGRAM_ALLOWED_CHANNEL_ID']?.trim() ?? '',
  };

  if (adminSet.size === 0) {
    console.warn('[config] WARNING: No ADMIN_ADDRESSES configured — admin endpoints are inaccessible.');
  }

  if (_config.NODE_ENV === 'production' && !_config.COOKIE_SECURE) {
    // This cannot happen with the current logic (production forces COOKIE_SECURE=true),
    // but guard against future env override mistakes.
    throw new Error('[config] FATAL: COOKIE_SECURE must be true in production. Set COOKIE_SECURE=true.');
  }

  return _config;
}

/** Call once per test to reset singleton (test isolation). */
export function _resetConfigForTest(): void {
  _config = null;
}
