# Crypto Forever — Setup Guide

> **Platform:** Crypto Forever — Your Crypto World. One Destination.
> **Last updated:** 2026-12-07
>
> This guide covers local development setup and a configuration/deployment
> checklist. It does **not** cover BSC Mainnet deployment of smart contracts —
> that requires a separate owner approval and deployment process.
>
> **This project has not been independently security-audited or declared production-ready.**
> Do not use it to handle real funds or make financial decisions.

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Repository Layout](#2-repository-layout)
3. [Local Development Setup](#3-local-development-setup)
4. [Environment Variables](#4-environment-variables)
5. [Running Tests](#5-running-tests)
6. [Production Build](#6-production-build)
7. [Production Deployment Checklist](#7-production-deployment-checklist)
8. [SQLite Database Notes](#8-sqlite-database-notes)
9. [Security Checklist](#9-security-checklist)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Prerequisites

| Requirement | Minimum version | Notes |
|-------------|----------------|-------|
| **Node.js** | 24.x | Built-in `node:sqlite` requires Node 24. Do **not** downgrade. |
| **npm** | 10.x | Comes with Node 24. |
| **Git** | Any | For cloning / version control. |
| **BNB Chain RPC** | — | Public `https://bsc-rpc.publicnode.com` supports `eth_getLogs` and `eth_call` (`bsc-dataseed.binance.org` throttles `eth_getLogs`). Use a dedicated RPC in production. |
| **Browser with wallet** | — | MetaMask, Trust Wallet, or any EIP-1193 wallet on **BNB Smart Chain (Chain ID 56)**. |

> **Windows users:** Use PowerShell and `;` to chain commands (`&&` causes parse errors).
> All paths in this document use forward slashes for readability; both work on Windows.

---

## 2. Repository Layout

```
crypto-forever/
├── backend/                 ← Fastify API server (Node 24 + SQLite)
│   ├── src/
│   │   ├── config/env.ts    ← Environment variable loading & validation
│   │   ├── db/schema.ts     ← SQLite schema (auto-created on first run)
│   │   ├── middleware/      ← requireAuth, requireAdmin, requireAgentId
│   │   ├── routes/          ← auth, posts, watchlist, settings, telegram, adminActivity
│   │   └── services/        ← agentIdVerifier, agentIdActivity, telegramCms, sessionStore, nonceStore
│   ├── tests/               ← Vitest integration tests
│   ├── data/                ← SQLite database file (created at runtime)
│   ├── .env.example         ← Copy to .env and fill in values
│   └── package.json
│
├── src/                     ← React + TypeScript frontend (Vite)
│   ├── components/          ← UI components (Market, Events & News, About, Admin)
│   ├── hooks/               ← useSession, useWatchlist, useAuth, useApiPosts, useSiteSettings
│   └── types/
│
├── tests/                   ← Frontend unit tests (`node --test`)
├── contracts/               ← Hardhat smart contract draft (do NOT touch here)
├── docs/HACKATHON_READINESS.md
├── .env.example             ← Frontend env vars (copy to .env.local)
├── SETUP.md                 ← This file
├── USER_TESTING.md          ← Manual QA checklist
└── README.md
```

---

## 3. Local Development Setup

### Step 1 — Clone & install

```powershell
git clone <repo-url> crypto-forever
Set-Location crypto-forever

# Install frontend dependencies
npm install

# Install backend dependencies
npm install --prefix backend
```

### Step 2 — Configure the backend

```powershell
Copy-Item backend\.env.example backend\.env
```

Open `backend/.env` and set at minimum:

```dotenv
# Your wallet address(es) that should have admin access — lowercase, 0x-prefixed
ADMIN_ADDRESSES=0xyourwalletaddresshere
```

All other values have working defaults for local development. See the
[Environment Variables](#4-environment-variables) section for the full table.

### Step 3 — Configure the frontend (optional)

The frontend works with defaults for local development. If your backend runs
on a non-default port:

```powershell
Copy-Item .env.example .env.local
# Edit .env.local:
# VITE_API_URL=http://localhost:3001
```

### Step 4 — Start the backend

```powershell
Set-Location crypto-forever\backend
npm run dev
```

Expected output:
```
Server listening at http://127.0.0.1:3001
```

The SQLite database is created automatically at `backend/data/crypto_forever.db`
on first run. No `CREATE TABLE` commands need to be run manually.

### Step 5 — Start the frontend

Open a **new terminal**:

```powershell
Set-Location crypto-forever

# Standard (browser only reaches via localhost)
npm run dev

# Accessible from embedded browsers or other devices on the same network
npx vite --host 0.0.0.0
```

Expected output:
```
  ➜  Local:   http://localhost:5173/
```

Open **http://localhost:5173** in your browser.

---

## 4. Environment Variables

### Frontend — `frontend/.env.local` (or root `.env.local`)

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_URL` | `http://localhost:3001` | Backend API base URL. Must match the backend origin exactly (no trailing slash). |

> **Never** put secrets in `VITE_*` variables — they are embedded in the
> browser bundle and visible to anyone.

### Backend — `backend/.env`

| Variable | Default | Required in production | Description |
|----------|---------|:----------------------:|-------------|
| `PORT` | `3001` | Recommended | TCP port the backend listens on. |
| `HOST` | `127.0.0.1` | **Yes** | Bind address. Use `127.0.0.1` to restrict to localhost (put a reverse proxy in front). Do **not** expose `0.0.0.0` directly in production. |
| `NODE_ENV` | `development` | **Yes** | Set to `production` in production. Enables `COOKIE_SECURE` automatically. |
| `SQLITE_DB_PATH` | `./data/crypto_forever.db` | Recommended | Absolute or relative path to the SQLite file. **Must point to persistent storage in production** (Render Free's container disk is ephemeral and loses data on restart/sleep). |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:4173` | **Yes** | Comma-separated list of allowed frontend origins. Must exactly match the scheme, host, and port of your deployed frontend. |
| `SIWE_DOMAIN` | `localhost` | **Yes** | The domain users sign in from. Must match the `window.location.hostname` of the frontend. Example: `<your-frontend-domain>` |
| `SIWE_URI` | `http://localhost:5173` | **Yes** | The URI of the frontend. Must match exactly what the frontend embeds in SIWE messages. Example: `https://<your-frontend-domain>` |
| `SIWE_CHAIN_ID` | `56` | No | Chain ID for BNB Smart Chain mainnet. Do not change unless testing on a testnet. |
| `BSC_RPC_URL` | `https://bsc-rpc.publicnode.com` | Recommended | BNB Smart Chain RPC endpoint for Agent ID verification and activity scans. Use a dedicated endpoint in production to avoid throttling. |
| `AGENT_ID_REGISTRY_ADDRESS` | `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` | No | Official SPACE ID Agent ID contract address on BNB Chain mainnet (`balanceOf`, `handleOf`). |
| `PARTICIPATING_CONTRACT_ADDRESSES` | _(falls back to registry)_ | Optional | Comma-separated deployed participating contract addresses for Admin On-Chain Activity scans. |
| `ADMIN_ADDRESSES` | _(empty)_ | Recommended | Comma-separated list of wallet addresses (lowercase, `0x`-prefixed) that have admin access. Empty denies all admin endpoints (`403`). |
| `COOKIE_SECRET` | _(ephemeral in dev)_ | **Yes** | Secret used to HMAC-sign session cookies (**minimum 64 characters** in production; `NODE_ENV=production` crashes on startup if missing or shorter). Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `SESSION_TTL_HOURS` | `24` | No | How long a session cookie lasts in hours. |
| `COOKIE_SECURE` | `false` | **Yes** | Set to `true` in production (requires HTTPS). Automatically forced to `true` when `NODE_ENV=production`. |
| `COOKIE_SAME_SITE` | `lax` | No | Cookie `SameSite` attribute. Use `lax` for same-site deployments, or `none` (with `COOKIE_SECURE=true`) when frontend and backend are on different cross-site origins. |
| `TELEGRAM_BOT_TOKEN` | _(empty)_ | If using Telegram media proxy | Server-side BotFather token used exclusively by `/api/media/telegram/:fileId`. Never expose in frontend env vars. |
| `TELEGRAM_WEBHOOK_SECRET` | _(empty)_ | If using Telegram webhook | Secret token verified via constant-time `X-Telegram-Bot-Api-Secret-Token` comparison on `POST /api/telegram/webhook`. |
| `TELEGRAM_ALLOWED_CHANNEL_ID` | _(empty)_ | If using Telegram webhook | Numeric ID (e.g. `-100...`) of the single authorized Telegram channel allowed to sync posts. |

> **Security:** Never commit `backend/.env` to version control. The
> `.gitignore` already excludes `.env` files. If you accidentally commit
> secrets, rotate them immediately.

---

## 5. Running Tests

```powershell
# Run the full backend test suite
npm test --prefix backend

# Run frontend unit tests and static checks
npx tsc -b --noEmit
npm run lint
node --test tests/chainSwitch.test.ts tests/urlSafety.test.ts
```

Backend tests use an **in-memory SQLite database** — no external services are required.
The BNB Chain RPC, SIWE signature verification, and Telegram Bot API calls are mocked in tests.

To run a specific test file:

```powershell
Set-Location backend
npx vitest run tests/watchlist.test.ts
```

---

## 6. Production Build

```powershell
# Build the frontend for production
npm run build --prefix c:\Users\UseR\Desktop\crypto-forever

# Output: dist/ directory (serve with any static file host)
```

```powershell
# Build the backend for production
npm run build --prefix c:\Users\UseR\Desktop\crypto-forever\backend

# Output: backend/dist/ directory
# Start with: node backend/dist/index.js
```

---

## 7. Production Deployment Checklist

> This checklist covers configuration requirements. It does not cover
> cloud-provider-specific setup (Kubernetes, Railway, Fly.io, VPS, etc.) or
> BSC Mainnet contract deployment.

### Backend

- [ ] `NODE_ENV=production` set in environment
- [ ] `COOKIE_SECRET` set to a strong random secret (minimum 32 characters)
- [ ] `HOST=127.0.0.1` — backend bound to localhost only; reverse proxy handles TLS termination
- [ ] `COOKIE_SECURE=true` — session cookie only sent over HTTPS
- [ ] `COOKIE_SAME_SITE=lax` (or `strict`) — appropriate for your deployment
- [ ] `CORS_ORIGINS` set to your production frontend origin only (no `localhost`)
- [ ] `SIWE_DOMAIN` set to your production domain (e.g. `app.cryptoforever.example.com`)
- [ ] `SIWE_URI` set to your production frontend URL (e.g. `https://app.cryptoforever.example.com`)
- [ ] `ADMIN_ADDRESSES` set to your admin wallet address(es)
- [ ] `BSC_RPC_URL` set to a private or rate-limited RPC endpoint
- [ ] `SQLITE_DB_PATH` set to an absolute path on persistent storage (not ephemeral)
- [ ] Database directory exists and is writable by the process user
- [ ] Backend process runs as a non-root user
- [ ] Rate limiting is enabled (already configured in `@fastify/rate-limit`)
- [ ] Logs do not contain wallet addresses, session IDs, or private keys
- [ ] `SESSION_TTL_HOURS` reviewed and set to an appropriate value

### Frontend

- [ ] `VITE_API_URL` set to your production backend URL (must be HTTPS)
- [ ] `dist/` served from a CDN or static host with HTTPS
- [ ] No `.env.local` or `.env` files deployed alongside `dist/`

### Reverse Proxy (nginx / Caddy / Traefik / etc.)

- [ ] TLS certificate configured and auto-renewing
- [ ] HTTP redirected to HTTPS
- [ ] `Strict-Transport-Security` header set
- [ ] `X-Frame-Options: SAMEORIGIN` or `Content-Security-Policy` configured
- [ ] Backend `/api/*` proxied to `127.0.0.1:3001`

### Pre-launch Smoke Tests

- [ ] `GET /api/health` returns `200` (`{"status":"ok",...}`)
- [ ] `GET /api/settings` returns `200` with public display settings
- [ ] `GET /api/posts` returns `200` (published posts only; drafts/deleted excluded)
- [ ] `GET /api/auth/session` returns `401` without cookie
- [ ] `POST /api/admin/posts` returns `401` without cookie (and `403` for non-admin wallets)
- [ ] SIWE sign-in flow works end-to-end in a real browser
- [ ] Session cookie has `HttpOnly`, `Secure`, and `SameSite` flags set

---

## 8. SQLite Database Notes

### Automatic schema creation

The database schema is created automatically when the backend starts for the
first time. All tables use `CREATE TABLE IF NOT EXISTS` (with safe additive
column checks via `PRAGMA table_info`) — restarting with persistent disk preserves
data, whereas ephemeral containers (such as Render Free tier) wipe SQLite on restart
or sleep. On first launch, `seedPostsIfEmpty` and `seedSiteSettingsIfEmpty` insert
initial entries only when their tables are empty.

Tables created:

| Table | Purpose |
|-------|---------|
| `sessions` | Server-side session storage (`address`, `agent_id_handle`, `agent_id_status`, `is_admin`, `expires_at`) |
| `nonces` | Single-use SIWE login nonces with expiry |
| `posts` | Events & News briefings (admin-managed and Telegram-synced, incl. soft-delete tombstones) |
| `watchlists` | Personal coin watchlists scoped to wallet address |
| `site_settings` | Public announcement banner and display configuration |
| `telegram_updates` | Processed Telegram webhook `update_id` idempotency log |
| `telegram_sync_logs` | Webhook outcome and audit log for `/api/admin/telegram/status` |

### Backup

SQLite stores all data in a single file (`SQLITE_DB_PATH`). Back it up with:

```bash
# Safe online backup (no downtime required)
sqlite3 crypto_forever.db ".backup crypto_forever_backup.db"
```

### Resetting the database (development only)

```powershell
# Stop the backend first, then:
Remove-Item backend\data\crypto_forever.db
# Restart the backend — schema recreated automatically
```

---

## 9. Security Checklist

> This is a development-time review checklist, not a formal security audit.

- [ ] No private keys, seed phrases, or mnemonics are stored anywhere in the codebase
- [ ] No API keys are hardcoded in source files
- [ ] `ADMIN_ADDRESSES` checked — only trusted wallets listed (empty deny-all confirmed)
- [ ] `COOKIE_SECRET` ≥ 64 characters in production
- [ ] All backend authorization uses server-managed signed `HttpOnly` session cookies only
- [ ] Agent ID verification is fail-closed: RPC failure sets `agentIdStatus="unavailable"` and grants zero Agent ID access
- [ ] All admin endpoints require `isAdmin === true` from the server-side session
- [ ] Cross-user data isolation verified: watchlist and session data are scoped to `session.address`
- [ ] Draft and deleted posts never appear on public `GET /api/posts` or `/api/posts/member`
- [ ] Post `image_url` accepts only `http(s)://` URLs or strict `/api/media/telegram/:fileId` paths; `external_url` allows `http(s)://` only; local Base64 uploads are removed
- [ ] Telegram webhook validates `X-Telegram-Bot-Api-Secret-Token` in constant time and restricts updates to `TELEGRAM_ALLOWED_CHANNEL_ID`
- [ ] No wallet private keys, seed phrases, or QR pairing codes are collected or stored
- [ ] No payments, trading, custody, or automatic transactions are implemented
- [ ] No fabricated data, fake testimonials, or misleading real-time price claims

---

## 10. Troubleshooting

### Backend does not start

```
Error: Cannot find module '...'
```
Run `npm install --prefix backend` to install dependencies.

---

### Frontend cannot reach the backend

```
net::ERR_CONNECTION_REFUSED
```

Check that the backend is running on port 3001:
```powershell
Invoke-WebRequest -Uri http://127.0.0.1:3001/api/health -UseBasicParsing
```
If using an embedded browser tool, start Vite with `--host 0.0.0.0`.

---

### SIWE sign-in fails: "SIWE domain mismatch"

The `SIWE_DOMAIN` in `backend/.env` must match the hostname in your browser address bar exactly.
- Local: `SIWE_DOMAIN=localhost`
- Production: `SIWE_DOMAIN=app.cryptoforever.example.com`

---

### SIWE sign-in fails: "SIWE chainId must be 56"

Your wallet is connected to the wrong network. Switch to **BNB Smart Chain (Chain ID 56)** in your wallet settings.

---

### Agent ID not detected after sign-in

Possible causes:
1. The wallet does not hold a BNB Chain Agent ID NFT from SPACE ID.
2. The BNB Chain RPC was unreachable at sign-in time (fail-closed). Sign out and try again.
3. The `BSC_RPC_URL` is throttled or incorrect. Try a different RPC endpoint.

---

### Admin controls not visible

Ensure your wallet address is listed in `ADMIN_ADDRESSES` in `backend/.env` (lowercase, `0x`-prefixed, comma-separated). Restart the backend after changing this value.

---

### Tests fail: "ADMIN_ADDRESSES not configured"

This warning is expected in some tests (cors.test.ts). The test suite still passes. The warning appears because those particular tests don't set `ADMIN_ADDRESSES` in the environment before building the app — it has no effect on test correctness.

---

### Database locked error

Only one process should write to the SQLite file at a time. Ensure there is only one backend process running:

```powershell
# Check for existing node processes
Get-Process node
```

---

*This document describes the local development setup and a production-readiness checklist. Cloud-provider-specific deployment instructions and BSC Mainnet contract deployment are out of scope and require a separate process.*
