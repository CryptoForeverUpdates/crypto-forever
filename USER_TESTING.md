# USER TESTING GUIDE
**Crypto Forever — QA Testing Documentation**
*Last Updated: 2026-11-26T22:56 UTC+6 | Run 2 — Resumed from checkpoint*

---

## 1. Automated Test Results

### 1.1 Backend Tests (Vitest)

**Result: 127/127 PASS — 10/10 test files (Verified in both Run 1 and Run 2)**

| Test File | Tests | Result | Coverage Area |
|-----------|-------|--------|---------------|
| `tests/phase6-security.test.ts` | 5 | ✅ PASS | CORS, rate limiting, error handling |
| `tests/admin-activity.test.ts` | 4 | ✅ PASS | Agent ID activity endpoint, CSV export |
| `tests/cors.test.ts` | 6 | ✅ PASS | CORS allowlist enforcement |
| `tests/phase4-agentid.test.ts` | 13 | ✅ PASS | Agent ID session, verification, fail-closed |
| `tests/auth.test.ts` | 22 | ✅ PASS | SIWE nonce, verify, session, sign-out |
| `tests/admin-persistence.test.ts` | 3 | ✅ PASS | Admin 403, DB persistence, Agent ID gate |
| `tests/watchlist.test.ts` | 15 | ✅ PASS | Watchlist CRUD, auth protection |
| `tests/research.test.ts` | 21 | ✅ PASS | Research CRUD, Agent ID gating, public access |
| `tests/posts.test.ts` | 20 | ✅ PASS | Posts CRUD, publish/unpublish, admin auth |
| `tests/phase4-integration.test.ts` | 18 | ✅ PASS | End-to-end auth + content flows |

**Command:** `npm test --prefix backend`
**Duration:** ~4.4 seconds
**Run 1 timestamp:** 2026-11-26T16:34:46Z
**Run 2 timestamp:** 2026-11-26T22:52:51Z (after BSC_RPC_URL change — all still PASS)

### 1.2 Frontend Tests

**Result: 11/11 PASS**

| Test | Result | Description |
|------|--------|-------------|
| classifyChainSwitchError - MetaMask 4001 rejection | ✅ PASS | User rejection classification |
| classifyChainSwitchError - 4902 chain not added | ✅ PASS | Chain-add flow trigger |
| classifyChainSwitchError - -32002 pending request | ✅ PASS | Duplicate request suppression |
| classifyChainSwitchError - rate-limited | ✅ PASS | Rate limit classification |
| classifyChainSwitchError - wagmi-wrapped rate-limit | ✅ PASS | Wrapped error unwrapping |
| ChainSwitchCoordinator - already on BSC | ✅ PASS | No-op on correct chain |
| ChainSwitchCoordinator - single-flight lock | ✅ PASS | Concurrent switch deduplication |
| ChainSwitchCoordinator - 4001 user rejection | ✅ PASS | No retry on user rejection |
| ChainSwitchCoordinator - 4902 add + verify | ✅ PASS | Add chain then verify |
| ChainSwitchCoordinator - rate-limit cooldown | ✅ PASS | Cooldown enforcement |
| ChainSwitchCoordinator - wrong chain after switch | ✅ PASS | Verification failure handling |

**Command:** `node --test tests/chainSwitch.test.ts`

### 1.3 Lint & Build

| Check | Result |
|-------|--------|
| `npm run lint` (oxlint, 70 files) | ✅ 0 warnings, 0 errors |
| `npx tsc --noEmit` (frontend) | ✅ 0 errors |
| `npm run build` (frontend, Vite) | ✅ 544 KB JS, 74 KB CSS |
| `npm run build --prefix backend` (tsc) | ✅ 0 errors |

---

## 2. Browser QA Results

### 2.1 Automated Browser Tests — Attempted Twice (Both BLOCKED by User Takeover)

Browser automation was attempted twice (Run 1 and Run 2). Both times the user pressed "Stop" in the browser panel during automated testing. This prevents automation from completing but confirms the site loads in the user's browser.

**Run 1 subagent:** Stopped during admin/session navigation
**Run 2 subagent** (ID: `7ee56628-4e6b-42fa-97e2-ae7f5d57983c`): Stopped at Step 1 — navigating to `http://localhost:5173/`

The user is actively viewing `http://localhost:5173/` (confirmed by active document metadata), confirming the site is accessible.

### 2.2 Partial Browser Verification (Pre-Takeover Evidence)

| Test | Status | Notes |
|------|--------|-------|
| `http://localhost:5173/` loads | ✅ VERIFIED | Site loaded with market data |
| `http://localhost:5173/premium` loads | ✅ VERIFIED | Premium page renders |
| `http://localhost:5173/admin` loads | ✅ VERIFIED | "Admin Access Required" for unauthenticated session |
| `GET /api/health` → 200 | ✅ VERIFIED | `{"status":"ok"}` |
| Unauthenticated `GET /api/admin/posts` → 401 | ✅ VERIFIED | Live API test |
| Non-admin `GET /api/admin/posts` → 403 | ✅ VERIFIED | Live API test |

---

## 3. Manual Testing Guide

> [!IMPORTANT]
> The following tests **must be completed manually** by the owner using MetaMask with the admin wallet `0x0d4f3635556B77583EFd1ad7a2462574E9879cd6`.

### 3.1 Prerequisites

1. Install MetaMask browser extension
2. Import or connect admin wallet `0x0d4f3635556B77583EFd1ad7a2462574E9879cd6`
3. Configure MetaMask for BNB Smart Chain (Chain ID: 56)
4. Start local servers:
   ```powershell
   # Terminal 1 (backend)
   cd c:\Users\UseR\Desktop\crypto-forever\backend
   npm run dev

   # Terminal 2 (frontend)
   cd c:\Users\UseR\Desktop\crypto-forever
   npx vite
   ```

---

### 3.2 TC-01: Wallet Connection & SIWE Login

**Steps:**
1. Open `http://localhost:5173`
2. Click "Connect Wallet" in the navbar
3. Select MetaMask in the wallet modal
4. Approve the connection in MetaMask
5. When prompted to switch to BNB Chain, approve
6. Click "Sign In" (SIWE signature request)
7. Sign the message in MetaMask (no gas, off-chain)

**Expected Results:**
- [ ] Wallet address displayed in navbar
- [ ] `name.ai` Agent ID handle displayed (if admin wallet has one)
- [ ] Admin button (shield icon, amber color) appears in navbar
- [ ] `GET /api/auth/session` returns `{"address":"0x0d4f...","isAdmin":true}`

**Pass Criteria:** Admin button visible, session shows `isAdmin: true`

---

### 3.3 TC-02: Admin Dashboard Access

**Steps:**
1. With admin wallet connected (TC-01 complete)
2. Click the Admin button (shield icon) in navbar
3. URL should change to `/admin`

**Expected Results:**
- [ ] Admin Dashboard renders with 5-tab sidebar: Overview, Posts, Events & News, Research Briefings, Agent ID Activity
- [ ] Overview tab shows metrics (post counts, event count, research count)
- [ ] Recent updates table visible

---

### 3.4 TC-03: Posts CRUD

**Steps:**
1. In Admin Dashboard, click "Posts" tab
2. Click "New Post" button
3. Fill in: Title, Category (Event/News/Research), Summary, Content, Image URL (optional)
4. Click "Save Draft" → verify post appears with "Draft" status
5. Click "Publish" → verify status changes to "Published"
6. Navigate to Market Page → Events & News → verify post appears publicly
7. Return to Admin → Posts → click "Edit" → change title → "Save"
8. Click "Unpublish" → verify status returns to "Draft"
9. Click "Delete" → confirm dialog → verify post removed

**Pass Criteria:** All CRUD operations complete without errors; published posts appear on public site

---

### 3.5 TC-04: Research Briefings + Agent ID Gate

**Steps:**
1. Admin Dashboard → "Research Briefings" tab
2. Create briefing with "Require Agent ID" checked → Publish
3. Navigate to Research section — verify content is gated (teaser only)
4. Create second briefing with "Require Agent ID" **unchecked** → Publish
5. Navigate to Research — verify second briefing is fully readable
6. Delete both test briefings

**Pass Criteria:** Agent ID gated briefing shows lock/teaser; public briefing fully readable

---

### 3.6 TC-05: Non-Admin Access Denial

**Steps:**
1. Disconnect admin wallet → Connect a different (non-admin) wallet
2. Complete SIWE login
3. Navigate to `http://localhost:5173/admin`

**Expected Results:**
- [ ] "Admin Access Required" page shown
- [ ] No dashboard content visible
- [ ] `GET /api/admin/posts` returns HTTP 403

---

### 3.7 TC-06: Premium Banner Click

**Steps:**
1. Navigate to `http://localhost:5173` (Market page)
2. Verify premium banner is visible at the top
3. Click the banner

**Expected Results:**
- [ ] Browser navigates to `/premium`
- [ ] Premium page renders with Crypto Forever branding
- [ ] No `$1`, `150%`, or financial promise text visible

---

### 3.8 TC-07: Mobile Responsiveness

**Steps:**
1. Open Chrome DevTools (F12) → Toggle device toolbar
2. Test at: 375px (iPhone SE), 390px (iPhone 14), 768px (iPad)

**Check on each breakpoint:**
- [ ] Navbar: hamburger menu appears on mobile
- [ ] Market table: scrollable horizontally or stacked
- [ ] Premium banner: readable, not overflowing
- [ ] Admin Dashboard: sidebar collapses or adapts
- [ ] Text: no overflow or truncation issues

---

### 3.9 TC-08: Backend Restart Persistence

**Steps:**
1. Create a test post via Admin Dashboard
2. Stop the backend: `Ctrl+C` in the backend terminal
3. Restart: `npm run dev`
4. Navigate to the site — verify the test post still exists

**Pass Criteria:** Content persists across backend restart

---

## 4. Known Issues — Updated Run 2

| Issue | Severity | Status |
|-------|----------|--------|
| Browser CRUD QA not automated (user takeover) | Medium | Requires manual testing (TC-03 to TC-06) |
| `npm audit` not run (no network in sandbox) | Low | Run before launch with network access |
| Agent ID Activity requires real BSC interactions | Low | Expected; shows "No data" until real users interact |
| `bsc-dataseed` RPC rejects `eth_getLogs` | **Fixed** | `BSC_RPC_URL` updated to `https://bsc-rpc.publicnode.com` in Run 2 |
| `backend/data/` not in `.gitignore` | **Fixed** | Added `backend/data/` to `.gitignore` in Run 2 |
| No E2E browser test suite (Playwright) | Low | Recommended for CI/CD pipeline |
