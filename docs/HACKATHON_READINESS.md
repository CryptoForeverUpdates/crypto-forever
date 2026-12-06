# Crypto Forever — Official Agent ID Hackathon Readiness Report

> **Important Honesty Notice:** This document reflects the exact local state of this repository. Nothing in this file claims mainnet deployment, BscScan contract verification, hackathon submission, live production verification, or guaranteed prize eligibility where those actions have not yet been executed and verified.

---

## 1. Project Identity

- **Project Name:** Crypto Forever
- **Slogan:** Your Crypto World. One Destination.
- **GitHub Repository:** https://github.com/CryptoForeverUpdates/crypto-forever
- **Public Website URL:** https://crypto-forever.vercel.app/
- **Official Campaign Rules:** https://www.binance.com/en/support/announcement/detail/95f5dbe0ea674a48a739b59e046648bf

---

## 2. Campaign Schedule & Tracks (Per Project Checklist)

As documented in [HACKATHON_REQUIREMENTS_CHECKLIST.md](../HACKATHON_REQUIREMENTS_CHECKLIST.md):

| Milestone / Award | Details |
| :--- | :--- |
| **Submission Period** | `Nov 18, 2026 08:00 UTC – Dec 9, 2026 08:00 UTC` |
| **Internal Review** | `Dec 9, 2026 – Dec 17, 2026` |
| **Public Review** | `Dec 17, 2026 – Dec 20, 2026` |
| **Total Prize Pool** | `60,000 USDC` |
| **Ecosystem Pioneer Award** | `29,000 USDC` |
| **Innovation Award** | `29,000 USDC` |
| **Community Award** | `2,000 USDC` |

---

## 3. Official SPACE ID Agent ID Contract Reference

All Agent ID contract details below come directly from the official campaign specification:

| Property | Value |
| :--- | :--- |
| **Network** | BNB Chain (BSC Mainnet, Chain ID `56`) |
| **Contract Address** | `0x60b9262456de011f7d15a54cdd8c48baaa8b022f` (`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`) |
| **Name** | `SPACE ID Agent ID` |
| **Symbol** | `AI` |
| **Standard** | `ERC-721` |
| **Transferability** | `Non-transferable` |
| **Documented Read-Only Verification** | `balanceOf(address)` (`> 0` indicates an Agent ID is held by the address); optional handle lookup via `handleOf(address)` |

### Implementation Details in This Repository

- **Backend Verifier:** [backend/src/services/agentIdVerifier.ts](../backend/src/services/agentIdVerifier.ts) calls read-only `balanceOf(address)` and `handleOf(address)` against `AGENT_ID_REGISTRY_ADDRESS` (`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` by default) over `BSC_RPC_URL`, caches positive/negative answers for 60 seconds, and **fails closed** (`unavailable` / `null`) when RPC lookups fail so RPC errors never look like fake verification or non-ownership.
- **Session States:** [backend/src/routes/auth.ts](../backend/src/routes/auth.ts) and [src/hooks/useSession.ts](../src/hooks/useSession.ts) explicitly separate `pending`, `verified`, `unverified`, and `unavailable` states.
- **Scope Disclosure:** Read-only `balanceOf(address)` verification confirms whether a connected wallet holds a SPACE ID Agent ID on BNB Chain, **but read-only verification alone does not satisfy hackathon integration rules that require a deployed, BscScan-verified project contract, open-source repository submission, or verified submission-period mainnet contract interactions**.

---

## 4. Project Smart Contract & On-Chain Deployment Status

| Check | Current Status | Evidence |
| :--- | :--- | :--- |
| **Local Draft Contract** | Present locally (not deployed) | [contracts/contracts/CryptoForeverAgentHub.sol](../contracts/contracts/CryptoForeverAgentHub.sol) (`Ownable2Step`, `Pausable`, non-payable, zero-token) |
| **BNB Chain Mainnet Deployment** | **NOT DEPLOYED** | No mainnet deployment address recorded; no on-chain deployment performed |
| **BscScan Contract Verification** | **NOT VERIFIED** | Depends on mainnet deployment first |
| **Submission-Period Mainnet Interactions** | **0 verified** | Project contract is not deployed on BNB Chain Mainnet |
| **Official Campaign Submission** | **NOT SUBMITTED** | Must be submitted manually by project owners through the official campaign portal |

---

## 5. Implemented Features & Verification Scope

### Public Website & Market Utility
- **Market Tracker ([src/components/MarketSection.tsx](../src/components/MarketSection.tsx), [src/services/marketApi.ts](../src/services/marketApi.ts)):** Paginated coin directory (`100` coins per page, up to `500` coins via CoinGecko primary with CoinPaprika fallback), search, sort, gainers/losers highlight cards, 7d sparklines, and coin detail modal ([src/components/CoinDetailModal.tsx](../src/components/CoinDetailModal.tsx)).
- **Data Provenance:** Displays the active provider name (`CoinGecko` or `CoinPaprika`), last-updated timestamp, and explicit delayed-data notice (`Source: <provider> (may be delayed)`); never labels cached or polled API data as real-time.
- **Watchlist ([backend/src/routes/watchlist.ts](../backend/src/routes/watchlist.ts)):** Authenticated, wallet-scoped persistence (PostgreSQL-less SQLite backend).
- **Events & News ([src/components/EventsNewsSection.tsx](../src/components/EventsNewsSection.tsx), [backend/src/routes/posts.ts](../backend/src/routes/posts.ts)):** Public feed backed by SQLite, displaying announcements, events, and Telegram-synced posts.
- **About & Official Agent ID Reference ([src/components/AboutSection.tsx](../src/components/AboutSection.tsx)):** Documents Crypto Forever, official SPACE ID Agent ID contract metadata, non-payment scope, and deployment status transparently.

### Authentication & Access Model (No Paid Tiers / No Premium)
- **Premium & Research Removed:** All paid membership tiers, Demo/Guest role switchers, Premium banners/pages/gates, and legacy Research views/routes have been completely removed.
- **Wallet Sign-In ([backend/src/routes/auth.ts](../backend/src/routes/auth.ts), [src/hooks/useAuth.ts](../src/hooks/useAuth.ts)):** Free SIWE (Sign-In With Ethereum) authentication using single-use nonces, domain/origin binding, and HMAC-signed `HttpOnly` session cookies (`SameSite=Lax`, `Secure` in production).
- **Chain Safety ([src/utils/chainSwitch.ts](../src/utils/chainSwitch.ts)):** Single-flight BSC chain-switch coordinator with RPC rate-limit handling.

### Telegram Channel CMS
- **Webhook Endpoint (`POST /api/telegram/webhook` in [backend/src/routes/telegram.ts](../backend/src/routes/telegram.ts)):**
  - Enforces a `64 KB` body limit and validates `X-Telegram-Bot-Api-Secret-Token` using constant-time comparison (`crypto.timingSafeEqual`).
  - Accepts **channel posts only** from the single configured `TELEGRAM_ALLOWED_CHANNEL_ID` (rejects direct messages, groups, arbitrary users, or mismatches; never accepts arbitrary Telegram users as admins).
  - Supports `channel_post`, `edited_channel_post`, and deletion updates (`deleted_channel_post` / `deleted_channel_posts`).
  - Uses `(telegram_chat_id, telegram_message_id)` uniqueness + `telegram_updates` `update_id` idempotency table + out-of-order / tombstone protection in [backend/src/services/telegramCms.ts](../backend/src/services/telegramCms.ts).
  - Preserves text, captions, entities/formatting, timestamps, and supported photo/document media via server-side proxy (`GET /api/media/telegram/:fileId`) so `TELEGRAM_BOT_TOKEN` is never exposed to clients.
- **Admin Sync Monitor (`GET /api/admin/telegram/status` & [src/components/AdminTelegramPanel.tsx](../src/components/AdminTelegramPanel.tsx)):** Protected by `requireAuth + requireAdmin`, displays webhook configuration status, synced/published/deleted counts, last sync timestamp, and recent sync logs.

### Admin CMS & Site Settings
- **Posts CRUD ([backend/src/routes/posts.ts](../backend/src/routes/posts.ts), [src/components/AdminDashboard.tsx](../src/components/AdminDashboard.tsx)):** Admin creation, editing, and deletion of announcements, events, and news.
- **Site Settings CMS (`GET /api/settings`, `PATCH /api/admin/settings` in [backend/src/routes/settings.ts](../backend/src/routes/settings.ts), [src/components/AdminSettingsPanel.tsx](../src/components/AdminSettingsPanel.tsx)):** Admin-editable announcement banner, hero badge/title/subtitle, market default page size, gainers/losers & sparkline toggles, and Telegram CMS notice.
- **On-Chain Agent ID Activity Scanner ([backend/src/routes/adminActivity.ts](../backend/src/routes/adminActivity.ts), [backend/src/services/agentIdActivity.ts](../backend/src/services/agentIdActivity.ts)):** Admin-only bounded log scanner for mint/transfer activity on the SPACE ID Agent ID contract.

---

## 6. Security & Non-Payment Posture

1. **Zero Crypto Payments or Fund Flows:** No token launch, no subscription billing, no native BNB/token transfers, no ERC-20 approvals, and no payment-collection smart contract calls exist anywhere in the frontend or backend.
2. **Server-Side Admin Enforcement:** Admin authorization (`requireAdmin` in [backend/src/middleware/auth.ts](../backend/src/middleware/auth.ts)) strictly checks `ADMIN_ADDRESSES` on the backend. Empty `ADMIN_ADDRESSES` denies all admin access (`403`).
3. **Secret Hygiene:** `COOKIE_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ALLOWED_CHANNEL_ID`, and `BSC_RPC_URL` live strictly in backend environment variables (documented in [backend/.env.example](../backend/.env.example)) and are never imported into Vite `VITE_*` variables or frontend source.
4. **Input Validation & Safety:** Zod validation on backend routes, strict HTTPS-only/relative URL sanitization for post media/sources, and `64 KB` webhook payload bounds.

---

## 7. Open-Source & Repository Hygiene Checklist

- [x] Source code hosted locally in repository layout matching `https://github.com/CryptoForeverUpdates/crypto-forever`.
- [x] Frontend TypeScript (`tsc -b --noEmit`), lint (`oxlint`), production bundle (`vite build`), and chain-switch unit tests run locally.
- [x] Backend TypeScript (`tsc --noEmit`) and Vitest integration suites run locally.
- [ ] Review git diff and commit/push verified local changes to `https://github.com/CryptoForeverUpdates/crypto-forever` (intentionally withheld per local-only execution policy).

---

## 8. Hosting & Production Readiness Requirements

As observed in [render.yaml](../render.yaml) and [backend/src/config/env.ts](../backend/src/config/env.ts), the repository currently targets preview hosting and requires the following production decisions and setup before live launch:

### 8.1 Render Free SQLite Persistence Limitations
- [render.yaml](../render.yaml) currently sets `plan: free` and `SQLITE_DB_PATH=./data/crypto_forever.db` on an **ephemeral** container filesystem without a persistent disk.
- Every deploy, restart, or sleep/wake cycle (`free` tier sleeps after 15 minutes of inactivity) **erases SQLite state**, including Events & News posts, Telegram sync state/tombstones, user watchlists, active SIWE sessions, and admin site settings.
- The `render.yaml` Blueprint also still contains `REPLACE_WITH_*` placeholders (`COOKIE_SECRET`, `CORS_ORIGINS`, `SIWE_DOMAIN`, `SIWE_URI`, `ADMIN_ADDRESSES`, `VITE_API_URL`) and omits Telegram CMS variables.

### 8.2 Required Persistent Storage / Database Decision
Before production launch, choose one of the following storage architectures:
1. **Render Starter + Persistent Disk:** Upgrade the backend web service from `free` to at least `starter` (prevents automatic 15-minute sleep), attach a Render Persistent Disk mounted at `/data`, and set `SQLITE_DB_PATH=/data/crypto_forever.db` (single-instance SQLite deployment).
2. **Managed External Database (PostgreSQL):** Replace SQLite (`node:sqlite`) with a managed PostgreSQL database if horizontal scaling, zero-downtime multi-instance deploys, or automated cloud backups are required.

### 8.3 Required Production Environment Variables (Names Only — Set Privately in Host Dashboard)
- **Backend (`crypto-forever-api`):**
  - `NODE_ENV=production`
  - `HOST=0.0.0.0` (with platform-injected `PORT`)
  - `SQLITE_DB_PATH` (e.g. `/data/crypto_forever.db` on a Persistent Disk)
  - `COOKIE_SECRET` (minimum `64` random hex/ASCII characters — startup fails closed if shorter)
  - `COOKIE_SECURE=true` (enforced in production)
  - `COOKIE_SAME_SITE` (`none` for cross-origin frontend/backend hosting; `lax` if served on same site/domain)
  - `SESSION_TTL_HOURS=24`
  - `CORS_ORIGINS` (exact HTTPS origin(s), e.g. `https://crypto-forever.vercel.app`)
  - `SIWE_DOMAIN` (exact frontend hostname, e.g. `crypto-forever.vercel.app`)
  - `SIWE_URI` (exact frontend origin, e.g. `https://crypto-forever.vercel.app`)
  - `SIWE_CHAIN_ID=56`
  - `BSC_RPC_URL` (reliable BNB Chain Mainnet RPC supporting `eth_getLogs` & `eth_call`)
  - `AGENT_ID_REGISTRY_ADDRESS=0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`
  - `PARTICIPATING_CONTRACT_ADDRESSES` (deployed project contract address, once deployed)
  - `ADMIN_ADDRESSES` (comma-separated lowercase `0x...` admin wallet addresses; empty denies all admin access)
  - `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ALLOWED_CHANNEL_ID`
- **Frontend (`Vercel` / Static Site build-time):**
  - `VITE_API_URL` (exact HTTPS URL of the deployed backend API, e.g. `https://crypto-forever-api.onrender.com`)

### 8.4 Cross-Origin Cookie Requirements
- Because the frontend (`https://crypto-forever.vercel.app` or a separate Render Static Site) runs on a different origin than a hosted backend API (e.g. `*.onrender.com`), authenticated session cookies (`crypto_forever_session`) require:
  - `COOKIE_SAME_SITE=none` AND `COOKIE_SECURE=true` on the backend.
  - Exact origin match in `CORS_ORIGINS` (Fastify CORS uses `credentials: true` and explicitly rejects unknown origins and `null` origin).
  - Note: Privacy browsers blocking third-party cookies may still interfere with cross-site cookies unless frontend and backend share a parent domain (e.g. `crypto-forever.example.com` and `api.crypto-forever.example.com`).

### 8.5 Telegram Webhook Activation Requirements
1. Configure `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, and `TELEGRAM_ALLOWED_CHANNEL_ID` in backend environment variables (never in `VITE_*` frontend variables).
2. Add your Telegram Bot as an administrator in the single authorized channel (`TELEGRAM_ALLOWED_CHANNEL_ID`).
3. Call Telegram Bot API `setWebhook` pointing to `https://<backend-host>/api/telegram/webhook` with `secret_token` set to the exact `TELEGRAM_WEBHOOK_SECRET` and `allowed_updates` including channel post updates (`channel_post`, `edited_channel_post`, plus deletion events if enabled for your bot integration).
4. Confirm `/api/admin/telegram/status` reports `webhookConfigured: true`, `allowedChannelConfigured: true`, and `mediaProxyConfigured: true`.

### 8.6 Live Integration Tests Still Required Before Release
- Wallet connect -> BSC Mainnet switch -> SIWE signature -> reload persistence of `HttpOnly` session cookie across `https://crypto-forever.vercel.app/`.
- Live BSC RPC `balanceOf` / `handleOf` verification for both Agent ID holders and non-holders, plus graceful `unavailable` handling on RPC failure.
- Live CoinGecko primary + CoinPaprika fallback market loading, pagination (`Load More Coins`), search, sort, and Watchlist persistence across page reload.
- Live Telegram channel post create, edit, and delete webhook delivery, plus `/api/media/telegram/:fileId` image display and admin post editing without losing Telegram images.
- Live Admin Dashboard CRUD, Site Settings (`GET /api/settings`, `PATCH /api/admin/settings`), and database durability across a backend restart.

---

## 9. Remaining Actions Required Before Hackathon Submission

1. **Git Review & Push:** Inspect all local changes, commit clean work, and push to `main` on GitHub.
2. **Smart Contract Decision & Deployment (Owner Action):**
   - Review [contracts/contracts/CryptoForeverAgentHub.sol](../contracts/contracts/CryptoForeverAgentHub.sol) (non-payable draft; `CATEGORY_ALL_MASK = 0x07` reserves bit 2).
   - Deploy `CryptoForeverAgentHub.sol` to BNB Chain Mainnet (`Chain ID 56`) from an authorized deployer wallet, verify source code on BscScan, and record verifiable mainnet interactions during the submission window (`Nov 18, 2026 08:00 UTC – Dec 9, 2026 08:00 UTC`).
3. **Production Hosting, Environment & Telegram Setup:** Configure persistent storage, production environment variables (`CORS_ORIGINS`, `COOKIE_SECRET`, `COOKIE_SAME_SITE`, `ADMIN_ADDRESSES`, `TELEGRAM_*`, `VITE_API_URL`), and Telegram `setWebhook`.
4. **Live End-to-End Verification:** Execute all live integration checks listed in Section 8.6 on `https://crypto-forever.vercel.app/`.
5. **Official Submission:** Submit the repository, live application URL, contract address, and BscScan verification link before **December 9, 2026 at 08:00 UTC**.
