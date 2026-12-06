# Crypto Forever — Real Browser QA Report

> [!NOTE]
> **Historical Snapshot (2026-11-26) — Superseded as of 2026-12-07:** Pre-dates removal of Demo Mode, Premium, and Research, and addition of About, Site Settings, and Telegram Channel CMS. See [README.md](README.md) and [docs/HACKATHON_READINESS.md](docs/HACKATHON_READINESS.md) for current repository status.

**Date:** 2026-11-26
**Target:** `http://localhost:5173` (frontend) · `http://127.0.0.1:3001` (backend)
**Disclaimer:** This report reflects automated/manual browser checks and non-destructive API checks on local dev servers. **This project has NOT been independently security-audited and is NOT production-ready.**

---

## 1. Executive Summary

- **Connect Wallet Root Cause Found & Fixed:**
  1. `WalletConnect.tsx` previously called `connect({ connector: connectors[0] })` directly without a modal and ignored `useConnect().error`, so clicking **Connect Wallet** in a browser with no injected wallet extension failed silently.
  2. `useAuth.ts` called `GET /api/auth/nonce` without the required `?address=` query parameter and used `window.location.host` (`localhost:5173`) instead of the server-provided `domain` (`localhost`).
  3. During browser QA on the first modal build, `backdrop-blur-xl` on `<header>` created a CSS containing block that clipped `fixed inset-0` inside the `65px` header. Fixed by rendering the Wallet modal via `createPortal(..., document.body)` with `Escape` key support.
- **Navbar Overflow Found & Fixed:**
  - `BUG-01` (vertical brand clipping at `1021px`) and `BUG-02` (`Admin` Demo Mode button overflowing `1280px` at `x=1351px`) were identified in real-browser bounding-box measurements and fixed in `Navbar.tsx` (`shrink-0 whitespace-nowrap`, hiding subtitle and `Demo Mode:` label below `2xl`).
- **Remaining Unverified Browser Checks:**
  - Browser QA subagent `8506823a` was stopped by user takeover (`agent-tab-4`) before reaching Tablet (`768x1024`), Mobile (`375x812`), and post-portal-fix modal re-verification.
  - Live wallet / SIWE / Agent ID / Admin Research Studio / Watchlist persistence tests require owner participation with genuine wallets and are marked **NOT TESTED**.

---

## 2. Test Results Matrix

| # | Test Scenario | Status | Evidence / Observed Behavior |
|---|---------------|--------|------------------------------|
| 1 | Homepage & initial load (`1280x800`) | **PASS** | `http://localhost:5173/` returned HTTP 200; title `"Crypto Forever — Your Crypto World. One Destination."`; `0` failed requests across 21–44 initial network requests. |
| 2a | Market live coin data | **PASS** | 100 coins (`100 shown`) loaded from CoinGecko Public API; Top 100 Market Cap `$2.12T`; 24h Volume `$132.08B`; Top Gainer `Pieverse (+30.07%)`; Top Loser `Rain (-7.21%)`. |
| 2b | Market tabs, search & sorting | **PASS** | `All Coins` (`100 shown`), `Top Gainers` (`88 shown`), `Top Losers` (`11 shown`); Search `BTC` → `1 shown`, `Bitcoin` → `2 shown`; column sorting verified across `Price`, `24h Change`, `Market Cap`, `#`. |
| 2c | Coin Detail Modal & Sparkline | **PASS** | Tested on `Bitcoin` and `Sky` (`SKY`, `$0.0473`, `+20.87%`); 7-Day Price Trend Live Sparkline SVG rendered; close button hid modal cleanly. |
| 2d | Visitor watchlist isolation (UI) | **PASS** | `0` watchlist star icons rendered in Market table or Coin Detail Modal for unauthenticated visitor. |
| 3 | Visitor Events & News gate | **PASS** | Rendered `"Events & News is Locked for Non-Premium Visitors"` with Zero Content Leakage; no member or draft posts visible. |
| 4 | Visitor Research index, `[Sample]` briefing & disclaimer | **PASS** | Rendered DYOR disclaimer banner, `"[Sample] BNB Chain Agent ID — Identity Layer Overview"` with `Fact` badge, truncated teaser, `"Agent ID required to read full briefing"` gate, and `0` Admin Research Studio controls. |
| 5 | Connect Wallet button & modal (Pre-Portal Fix) | **FAIL → FIXED** | Click opened `role="dialog"` with clear `"No EIP-1193 or EIP-6963 wallet provider was found in this browser..."` guidance + gasless SIWE notice, **but** `<header>`'s `backdrop-blur-xl` trapped `fixed inset-0` inside `65px` height (`dialogBox.height = 64`), clipping the title & close button. Fixed via `createPortal(..., document.body)` + `Escape` handler (post-fix browser re-check pending). |
| 6 | Desktop Header Layout (`1280x800`) | **FAIL → FIXED** | Brand height fixed (`28px` / `44.5px <= 65px`), **but** `"Admin"` Demo Mode button reached `x=1351.05px > 1280px`. Fixed in `Navbar.tsx` by hiding subtitle & `Demo Mode:` label below `2xl` (post-fix browser re-check pending). |
| 7 | Footer & Responsive (`768x1024` Tablet, `375x812` Mobile) | **NOT TESTED** | Footer observed in accessibility tree (`contentinfo`), but dedicated Tablet/Mobile checks were not reached before user takeover in `agent-tab-4`. |
| 8 | Live Wallet connect, SIWE login, Agent ID / Non-Agent-ID MemberBadge, Wrong-chain, Account switch, Logout | **NOT TESTED** | Embedded browser has no wallet extensions; requires owner participation in external browser (Chrome/Brave/Edge) with genuine BNB Chain wallets. |
| 9 | Admin Research Studio CRUD (`Create`, `Edit`, `Fact`/`Estimate`/`Unknown`, `Publish`/`Unpublish`/`Deactivate`, `Delete`) | **NOT TESTED** | Requires owner participation with a wallet in `ADMIN_ADDRESSES`. |
| 10 | Personal Watchlist CRUD & reload persistence | **NOT TESTED** | Requires owner participation with an authenticated wallet. |
| 11 | Direct unauthenticated API security checks (`127.0.0.1:3001`) | **PASS** | `/api/health` → `200`; `/api/research` → `200` (sample index only); `/api/research/sample-bnb-agent-id-overview`, `/api/admin/research`, `/api/watchlist`, `/api/posts/member`, `/api/auth/session` all returned `401`. |

---

## 3. External Browser Testing Instructions (For Owner)

Because embedded preview browsers do not expose MetaMask / Binance Wallet extensions:
1. Open `http://localhost:5173` in Chrome, Brave, or Edge with **MetaMask** or **Binance Wallet** installed.
2. Click **Connect Wallet** → select your wallet from the modal → approve connection on **BNB Smart Chain (Chain ID 56)** → sign the gasless SIWE message.
3. Verify:
   - Agent ID wallet → emerald `Agent ID Verified` badge in Navbar, `Events & News` unlocked, full `[Sample]` Research briefing unlocked.
   - Non-Agent-ID wallet → grey `Wallet Connected` badge, `Events & News` and full Research remain gated, Watchlist star/unstar persists across page reload.
   - Admin wallet (`ADMIN_ADDRESSES` in `backend/.env`) → `Admin Research Studio` appears in Research section.
