# Crypto Forever

> **Your Crypto World. One Destination.**

Crypto Forever is a **React + TypeScript + Vite** cryptocurrency dashboard paired with a **Fastify + Node.js + SQLite** backend. It combines a public market tracker, wallet-scoped coin watchlist, wallet Sign-In With Ethereum (SIWE) authentication, read-only BNB Chain SPACE ID Agent ID verification, curated Events & News, a Telegram Channel CMS webhook integration, and server-side administrative controls.

> **Status & Scope Notice:** This repository is a local development codebase that has not yet been independently security-audited or declared production-ready. Crypto Forever is an independent project and has **no official Binance affiliation or endorsement**. No payments, token sales, swaps, custody, or transaction signing are implemented.

---

## Key Features

### 1. Public Cryptocurrency Market Tracker
- Powered by public market APIs (**CoinGecko** primary, **CoinPaprika** fallback) with `100` coins per page (up to `500` coins via `Load More Coins`).
- Displays USD prices, 24-hour percentage changes, market capitalization, 7-day sparklines, Top Gainers & Losers spotlight cards, search, sorting, and a coin detail modal.
- **Market data may be delayed.** The interface displays the active data provider and fetch timestamp rather than claiming real-time feeds.

### 2. Wallet Connection, SIWE Auth & Read-Only Agent ID Verification
- Connects injected EIP-1193 / EIP-6963 browser wallets and switches to **BNB Smart Chain (`Chain ID 56`)**.
- Authenticates users via **gasless SIWE** (`GET /api/auth/nonce`, `POST /api/auth/verify`, `GET /api/auth/session`, `POST /api/auth/logout`) backed by single-use nonces and HMAC-signed `HttpOnly` session cookies.
- Verifies **SPACE ID Agent ID** ownership **read-only** via `balanceOf(address)` and `handleOf(address)` against the BNB Chain registry (`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`).
- Fails closed on RPC failure and clearly distinguishes `pending`, `verified`, `unverified`, and `unavailable` states.
- **No paid Premium membership, Demo/Guest role switchers, or Research briefings exist.**
- Signed-in wallets also unlock a personal, wallet-scoped **Watchlist** (`GET`/`POST`/`DELETE /api/watchlist`).

### 3. Events & News and Telegram Channel CMS
- Public **Events & News** feed backed by SQLite (`GET /api/posts`), plus an **About** page documenting project scope and Agent ID contract metadata.
- **Telegram Channel CMS (`POST /api/telegram/webhook`, `GET /api/media/telegram/:fileId`):**
  - Verifies `X-Telegram-Bot-Api-Secret-Token` in constant time (`crypto.timingSafeEqual`).
  - Accepts channel updates strictly from a single configured `TELEGRAM_ALLOWED_CHANNEL_ID` (rejecting private user messages and unauthorized chats).
  - Synchronizes create, edit, and delete channel events idempotently and proxies raster images server-side without exposing `TELEGRAM_BOT_TOKEN`.

### 4. Server-Side Admin Controls
- Admin access is controlled strictly **server-side** via `ADMIN_ADDRESSES` (`requireAuth` + `requireAdmin`; an empty allowlist denies all admin routes with HTTP `403`).
- Admins can create, edit, publish/unpublish, and delete Events & News posts, manage public site settings and announcement banners (`PATCH /api/admin/settings`), monitor Telegram sync logs (`GET /api/admin/telegram/status`), and inspect on-chain Agent ID contract activity (`GET /api/admin/agent-id-activity`).
- **Local image file uploads are unavailable in this release.** Post cover images require a valid `http://` or `https://` URL, or an existing Telegram-synced `/api/media/telegram/<fileId>` proxy path (preserved on metadata edits).

---

## Running Locally

### Prerequisites
- **Node.js 24.x** (uses built-in `node:sqlite`) and **npm 10.x**

### 1. Start the Backend (`http://localhost:3001`)

```bash
cd backend
npm install
cp .env.example .env
# Optional for admin UI: set ADMIN_ADDRESSES=0xyourwalletaddress in backend/.env
npm run dev
```

### 2. Start the Frontend (`http://localhost:5173`)

```bash
npm install
npm run dev
```

### Verification & Production Build

```bash
# Frontend checks
npx tsc -b --noEmit
npm run lint
npm run build
npm run preview
node --test tests/chainSwitch.test.ts tests/urlSafety.test.ts

# Backend checks
cd backend
npx tsc --noEmit
npm test
```

For full setup instructions, hosting requirements, and hackathon readiness status, see [SETUP.md](SETUP.md) and [docs/HACKATHON_READINESS.md](docs/HACKATHON_READINESS.md).
