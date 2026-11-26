# PHASE 7 — PRODUCTION SECURITY AUDIT
**Project:** Crypto Forever  
**Repository:** https://github.com/CryptoForeverUpdates/crypto-forever  
**Audit Date:** 2026-11-27  
**Auditor:** Antigravity (AI-assisted, READ-ONLY)  
**Commit audited:** `b3b5edf` (local `main` = remote `main`)

---

## Summary Table

| Category | Status | Severity |
|---|---|---|
| 1. Environment & Secrets | ⚠️ WARNING | Low |
| 2. Authentication & Authorization | ✅ PASS | — |
| 3. API & Database | ✅ PASS | — |
| 4. Smart Contract | ✅ PASS | — |
| 5. Dependencies & Build | ⚠️ WARNING | Low |
| 6. Deployment Readiness | ⚠️ WARNING | Medium |

**Production launch blockers: 0 critical.**  
**Recommended fixes before launch: 4 (all Low–Medium severity).**

---

## 1. Environment & Secrets

### 1.1 COOKIE_SECRET minimum length ✅ PASS

**File:** [`backend/src/config/env.ts:55`](backend/src/config/env.ts#L55)

```ts
if (nodeEnv === 'production' && rawCookieSecret.length < 64) {
  throw new Error('[config] FATAL: COOKIE_SECRET must be set (minimum 64 characters) in production. ...');
}
```

Production startup **hard-fails** if `COOKIE_SECRET` is absent or under 64 characters.  
Dev fallback uses `randomBytes(32).toString('hex')` — ephemeral, never logged. ✅

### 1.2 `.env.example` comment out of sync ⚠️ WARNING

**File:** [`backend/.env.example`](backend/.env.example) (line ~31)

```
# Required in production (minimum 32 chars). Generate with:
```

The comment still says **"minimum 32 chars"** but the enforced minimum is now **64 characters** (`env.ts:55`). This will mislead operators who generate a 32-char secret and get a production crash.

**Fix:**
```diff
-# Required in production (minimum 32 chars). Generate with:
+# Required in production (minimum 64 chars). Generate with:
```

### 1.3 No real secrets committed ✅ PASS

Verified via `git ls-files`:
- `.env`, `backend/.env`, `contracts/.env` — all excluded by `.gitignore`
- `.env.example` files: `COOKIE_SECRET=`, `ADMIN_ADDRESSES=`, `DEPLOYER_PRIVATE_KEY=`, `BSCSCAN_API_KEY=` — all empty placeholders
- `contracts/.env.example`: `DEPLOYER_PRIVATE_KEY=` empty ✅
- No API keys, tokens, or private keys found in any committed file

### 1.4 Frontend environment variable exposure ✅ PASS

**File:** [`src/lib/env.ts`](src/lib/env.ts)

Only `import.meta.env.DEV` (a Vite build flag) and `VITE_API_URL` are used by the frontend. No backend secrets, `COOKIE_SECRET`, `ADMIN_ADDRESSES`, or private keys are referenced in any frontend source file. ✅

### 1.5 COOKIE_SECURE auto-set in production ✅ PASS

**File:** [`backend/src/config/env.ts:98`](backend/src/config/env.ts#L98)

```ts
COOKIE_SECURE: process.env['COOKIE_SECURE'] === 'true' || nodeEnv === 'production',
```

And a secondary guard:
```ts
if (_config.NODE_ENV === 'production' && !_config.COOKIE_SECURE) {
  throw new Error('[config] FATAL: COOKIE_SECURE must be true in production.');
}
```

`COOKIE_SECURE` is **forced true in production** regardless of env var. Cannot be overridden to false in production. ✅

---

## 2. Authentication & Authorization

### 2.1 SIWE nonce generation and expiry ✅ PASS

**File:** [`backend/src/services/nonceStore.ts`](backend/src/services/nonceStore.ts)

- Nonces: `randomBytes(16).toString('hex')` — 128-bit, cryptographically secure ✅
- TTL: **5 minutes** — appropriate for SIWE flows ✅
- Nonces stored in SQLite with `expires_at` and `used` columns ✅

### 2.2 Nonce single-use (replay attack prevention) ✅ PASS

```ts
// Atomically mark as used
const result = db.prepare('UPDATE nonces SET used = 1 WHERE id = ? AND used = 0').run(row.id);
if (result.changes === 0) {
  throw new Error('Nonce has already been used (concurrent request).');
}
```

The atomic `UPDATE … WHERE used = 0` with `changes === 0` check prevents replay attacks even under concurrent requests. ✅

### 2.3 Signature verification order ✅ PASS

**File:** [`backend/src/routes/auth.ts:291`](backend/src/routes/auth.ts#L291)

Verification order:
1. Schema validation
2. SIWE message parse
3. Domain check
4. Chain ID check
5. URI check
6. Address format check
7. **Signature verification** (`viem.verifyMessage`) ← before nonce consume
8. **Nonce consume** ← so valid nonces are not burned on bad signatures

This is the correct order. Nonces are only consumed on cryptographically valid signatures. ✅

### 2.4 Session cookie security ✅ PASS

**File:** [`backend/src/routes/auth.ts:343`](backend/src/routes/auth.ts#L343)

```ts
reply.setCookie(COOKIE_NAME, session.id, {
  httpOnly: true,
  signed: true,
  secure: cfg.COOKIE_SECURE,     // forced true in production
  sameSite: cfg.COOKIE_SAME_SITE,
  path: '/',
  maxAge: cfg.SESSION_TTL_HOURS * 3_600,
});
```

All four critical cookie flags set: `HttpOnly` ✅, `Signed` (HMAC) ✅, `Secure` (forced in prod) ✅, `SameSite` (configurable, default `lax`) ✅

### 2.5 Session storage and ID strength ✅ PASS

**File:** [`backend/src/services/sessionStore.ts`](backend/src/services/sessionStore.ts)

- Session IDs: `randomBytes(16).toString('hex')` — 128-bit, server-side ✅
- Sessions backed by SQLite with `expires_at` column ✅
- Lazy expiry deletion on `getSession` ✅
- Periodic purge every 30 minutes via `setInterval(purgeExpiredSessions, 30 * 60_000)` ✅

### 2.6 Admin authorization ✅ PASS

**File:** [`backend/src/middleware/requireAdmin.ts`](backend/src/middleware/requireAdmin.ts)

```ts
// Never trusts client-supplied role fields.
if (!request.session.isAdmin) {
  return reply.code(403).send({ error: 'Admin access required.' });
}
```

Admin status is derived **exclusively from the server-side session** (`isAdmin` set at login time from `ADMIN_ADDRESSES` env-var allowlist). Frontend role state is never trusted. ✅

All admin routes use `preHandler: [requireAuth, requireAdmin]`. Verified on:
- `GET /api/admin/posts`
- `POST /api/admin/posts`
- `PATCH /api/admin/posts/:id`
- `DELETE /api/admin/posts/:id`
- `GET /api/admin/agent-id-activity`
- All research admin CRUD routes

### 2.7 Agent ID verification — fail-closed ✅ PASS

**File:** [`backend/src/routes/auth.ts:319`](backend/src/routes/auth.ts#L319)

```ts
// SECURITY INVARIANT: an RPC error must NEVER be treated as proof of Agent ID ownership.
let agentIdHandle: string | null = null;
try {
  const result = await verifyAgentId(address);
  agentIdHandle = result.handle;
} catch (err) {
  // RPC failure → no Agent ID access granted (fail-closed).
  agentIdRpcWarning = 'Agent ID verification is temporarily unavailable. ...';
}
```

RPC errors result in `agentIdHandle = null` and all Agent ID-gated routes return 403. ✅  
Tested by `tests/auth.test.ts` — 22/22 tests pass including RPC failure scenarios. ✅

### 2.8 CORS configuration ✅ PASS

**File:** [`backend/src/index.ts`](backend/src/index.ts)

```ts
origin: (origin, cb) => {
  if (!origin) {
    cb(null, false);  // No CORS headers for server-to-server/same-origin
  } else if (cfg.CORS_ORIGINS.includes(origin)) {
    cb(null, true);
  } else {
    cb(new Error(`CORS: origin '${origin}' not allowed`), false);
  }
},
credentials: true,
```

- Null origin (sandboxed iframes, `data:` URLs) explicitly denied CORS headers ✅
- Allowlist-based, no wildcard (`*`) ✅
- `credentials: true` correctly paired with specific origin ✅
- Tested: `tests/cors.test.ts` — 6/6 pass ✅

### 2.9 CSRF protection ✅ PASS

The app uses **SameSite=Lax** cookies (default) with **signed HttpOnly cookies**. The CORS allowlist prevents cross-origin browser requests from reaching auth endpoints with credentials. No form-based mutation routes — all mutations require a JSON body from an authenticated CORS-approved origin.

> [!NOTE]
> `SameSite=Lax` is the browser default for modern browsers and is appropriate for most deployments. If the frontend and backend are served from different subdomains, consider `SameSite=None; Secure` with explicit CSRF token validation.

### 2.10 Error handler — no internal detail leakage ✅ PASS

**File:** [`backend/src/index.ts:109`](backend/src/index.ts#L109)

```ts
const msg = cfg.NODE_ENV === 'production' ? 'Internal server error.' : (errObj.message ?? 'Unknown error.');
```

Stack traces and internal messages are suppressed in production. ✅

---

## 3. API & Database

### 3.1 Input validation ✅ PASS

All routes use **Zod schemas** for structured input validation:

| Route | Schema |
|---|---|
| `GET /api/auth/nonce` | `EthAddressSchema` — regex `/^0x[0-9a-fA-F]{40}$/` |
| `POST /api/auth/verify` | `VerifyBodySchema` — message min(1), signature regex |
| `POST /api/admin/posts` | `CreatePostSchema` — title max(200), category enum, URLs validated |
| `GET /api/admin/agent-id-activity` | `QuerySchema` — sortBy enum, pageSize max(100), search max(120) |
| `POST /api/watchlist` | `AddCoinBody` — coinId regex `/^[a-z0-9-]+$/`, symbol regex `/^[A-Z0-9]+$/` |
| `DELETE /api/watchlist/:coinId` | `CoinIdParam` validated before use |
| Research routes | Full Zod schemas with max lengths on all fields |

No raw user input passes directly to any query without schema validation first. ✅

### 3.2 SQL injection prevention ✅ PASS

All database operations use **parameterized prepared statements** via `node:sqlite`:

```ts
// Example from watchlist.ts
db.prepare('DELETE FROM watchlists WHERE address = ? AND coin_id = ?').run(address, coinId);
```

No string concatenation into SQL queries found in any file. No `db.exec()` with user input detected. ✅

### 3.3 Database schema constraints ✅ PASS

**File:** [`backend/src/db/schema.ts`](backend/src/db/schema.ts)

- `posts.status CHECK (status IN ('draft','published'))` ✅
- `posts.category CHECK (category IN ('Event','News','Research'))` ✅
- `research.uncertainty_label CHECK (uncertainty_label IN ('Fact', 'Estimate', 'Unknown'))` ✅
- `research.status CHECK (status IN ('draft', 'published', 'archived'))` ✅
- `watchlists UNIQUE(address, coin_id)` — prevents duplicate watchlist entries ✅
- `PRAGMA foreign_keys = ON` ✅
- `PRAGMA journal_mode = WAL` — write-ahead logging for concurrent reads ✅

### 3.4 Draft content leakage prevention ✅ PASS

From `posts.ts` and `research.ts` comments:
- **Public endpoints** filter `WHERE status = 'published'` only
- **Draft posts are never returned to non-admin requests** — not even field names
- **Research public index** returns only teaser (first 280 chars), never full `overview` or premium fields
- **Draft research slugs** return 404 (not 403) on member endpoint — avoids confirming existence

### 3.5 Data isolation between users ✅ PASS

All user-scoped queries include `address = ?` from the **server-side session**, not from client input:

```ts
const address = request.session!.address;
db.prepare('DELETE FROM watchlists WHERE address = ? AND coin_id = ?').run(address, coinId);
```

A user cannot access or modify another user's data. ✅

### 3.6 Rate limiting ✅ PASS

**File:** [`backend/src/index.ts`](backend/src/index.ts)

```ts
await app.register(fastifyRateLimit, {
  global: true,
  max: 100,
  timeWindow: '1 minute',
  errorResponseBuilder: () => ({ error: 'Too many requests. Please wait before retrying.' }),
});
```

Global rate limiting: **100 req/min** applied to all routes. ✅

> [!NOTE]
> The auth endpoint (`POST /api/auth/verify`) shares the global limit. Consider adding a stricter per-IP limit (e.g., 10 req/min) specifically for `/api/auth/verify` to slow wallet brute-force or nonce-exhaustion attempts in production.

### 3.7 Sensitive data in logs ✅ PASS

All `console.*` calls reviewed:

| File | Line | Content |
|---|---|---|
| `index.ts:109` | `console.log` | Server startup address/port — safe |
| `config/env.ts` | `console.warn` | Cookie secret NOT set warning, no value logged |
| `auth.ts:189` | `console.warn` | RPC failure, truncated to 120 chars, no credentials |
| `agentIdActivity.ts:232` | `console.error` | Error name only, no URLs or tokens |
| `agentIdVerifier.ts:107` | `console.error` | Error name + first 10 chars of address only |

No session IDs, cookie secrets, private keys, RPC URLs, or wallet addresses are logged in full. ✅

### 3.8 URL sanitization ✅ PASS

**File:** [`backend/src/routes/posts.ts:440`](backend/src/routes/posts.ts#L440)

```ts
const SAFE_URL_RE = /^https?:\/\/.+/i;
function sanitiseUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!SAFE_URL_RE.test(trimmed)) return null;
  return trimmed;
}
```

`javascript:`, `data:`, and other dangerous schemes are blocked on all URL fields. ✅  
Research routes use `SafeUrlSchema` with Zod `.refine()` checks for the same. ✅

### 3.9 CSV injection prevention ✅ PASS

**File:** [`backend/src/routes/adminActivity.ts:31`](backend/src/routes/adminActivity.ts#L31)

```ts
// Neutralize spreadsheet formula injection (=, +, -, @)
const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
```

Formula injection characters are prefixed with `'` before CSV export. ✅

### 3.10 Watchlist size limit ✅ PASS

```ts
const WATCHLIST_LIMIT = 100;
// Enforce size limit
const { cnt } = db.prepare('SELECT COUNT(*) AS cnt FROM watchlists WHERE address = ?').get(address);
if (cnt >= WATCHLIST_LIMIT) {
  return reply.code(422).send({ error: `Watchlist limit reached (${WATCHLIST_LIMIT} coins).` });
}
```

Prevents unbounded database growth per user. ✅

---

## 4. Smart Contract

### 4.1 Contract architecture ✅ PASS

**File:** [`contracts/contracts/CryptoForeverAgentHub.sol`](contracts/contracts/CryptoForeverAgentHub.sol)

- Inherits `Ownable2Step` — two-step ownership transfer prevents accidental transfers ✅
- Inherits `Pausable` — emergency circuit breaker ✅
- Solidity `^0.8.24` — overflow checks built-in ✅
- **Non-custodial**: contract is non-payable; no `receive()` or `fallback()` — cannot hold ETH or tokens ✅
- Optimizer enabled (200 runs) with `evmVersion: 'cancun'` ✅

### 4.2 Access control ✅ PASS

Owner-only functions: `publishBriefing`, `setBriefingActive`, `pause`, `unpause` — all use `onlyOwner` modifier. ✅

Member functions: `activateOrUpdateProfile`, `endorseBriefing` — gated by `_requireAgentId`:
```solidity
function _requireAgentId(address account) private view returns (string memory) {
    if (agentIdRegistry.balanceOf(account) == 0) {
        revert AgentIdRequired();
    }
    return agentIdRegistry.handleOf(account);
}
```
Calls the **immutable** registry contract. Registry address set once at construction and cannot be changed. ✅

### 4.3 Registry validation at construction ✅ PASS

```solidity
constructor(address initialRegistry, address initialOwner) Ownable(initialOwner) {
    if (initialRegistry == address(0) || initialRegistry.code.length == 0) {
        revert InvalidRegistry();
    }
    agentIdRegistry = IHandleRegistry(initialRegistry);
}
```

Rejects zero-address and EOA addresses at deploy time. ✅

### 4.4 Endorsement single-use (Sybil resistance) ✅ PASS

```solidity
if (hasEndorsed[briefingId][msg.sender]) revert AlreadyEndorsed();
hasEndorsed[briefingId][msg.sender] = true;
```

One endorsement per address per briefing. Combined with soulbound Agent ID requirement — Sybil-resistant. ✅

### 4.5 Input validation on-chain ✅ PASS

| Check | Code |
|---|---|
| `briefingId != bytes32(0)` | `if (briefingId == bytes32(0)) revert InvalidBriefingId();` |
| `contentHash != bytes32(0)` | `if (contentHash == bytes32(0)) revert InvalidContentHash();` |
| `category <= MAX_CATEGORY_ID (2)` | `if (category > MAX_CATEGORY_ID) revert InvalidCategory();` |
| `categoryMask <= 0x07` | `if (categoryMask > CATEGORY_ALL_MASK) revert InvalidCategoryMask();` |
| symbol count ≤ 10 | `if (trackedSymbols.length > MAX_WATCHLIST_SYMBOLS) revert TooManySymbols();` |
| symbol length 1–12 bytes | `if (len == 0 || len > MAX_SYMBOL_LENGTH) revert InvalidSymbol();` |

All custom errors — gas-efficient. ✅

### 4.6 Mainnet deployment safety guard ✅ PASS

**File:** [`contracts/scripts/deploy.ts:9`](contracts/scripts/deploy.ts#L9)

```ts
if (chainId === 56 && process.env.CONFIRM_MAINNET_DEPLOY !== 'true') {
  throw new Error(
    'Mainnet deployment blocked by safety check. Set CONFIRM_MAINNET_DEPLOY=true only after explicit approval.',
  );
}
```

Accidental mainnet deployment is blocked without an explicit environment variable override. ✅

### 4.7 No hardcoded credentials in contracts ✅ PASS

No private keys, seed phrases, or API credentials found in Solidity source or deploy scripts. `DEPLOYER_PRIVATE_KEY` is loaded from environment only and excluded from `.gitignore`. ✅

### 4.8 `endorsementCount` overflow ⚠️ WARNING (Low)

**File:** [`contracts/contracts/CryptoForeverAgentHub.sol`](contracts/contracts/CryptoForeverAgentHub.sol)

```solidity
struct BriefingAnchor {
    ...
    uint32 endorsementCount;
    ...
}
anchor.endorsementCount += 1;  // No unchecked block
```

`uint32` max is ~4.29 billion — functionally inexhaustible for real-world usage. However, `checkInCount` in `MemberProfile` is also `uint32`:

```solidity
profile.checkInCount += 1;  // No unchecked block, in non-payable path
```

Solidity 0.8.x will revert on overflow, so there is no security risk — these will simply revert if ever reached. This is correct behavior but worth noting.

**Recommendation:** Add `unchecked { ... }` blocks (as already done for `totalMembers`, `totalBriefings`, `totalEndorsements`) to save gas on the hot path.

---

## 5. Dependencies & Build

### 5.1 Backend TypeScript ✅ PASS

```
npx tsc --noEmit → EXIT:0 (0 errors)
```

### 5.2 Frontend TypeScript ✅ PASS

```
npx tsc --project tsconfig.app.json --noEmit → EXIT:0 (0 errors)
```

### 5.3 Backend tests ✅ PASS

```
Test Files  10 passed (10)
      Tests  127 passed (127)
   Duration  4.64s
```

Covered test suites:
- `cors.test.ts` (6) — CORS allowlist enforcement
- `auth.test.ts` (22) — SIWE flow, fail-closed Agent ID, session handling
- `admin-activity.test.ts` (4) — admin endpoint + RPC failure handling
- `admin-persistence.test.ts` (3) — session and DB persistence
- `posts.test.ts` (20) — CRUD, draft isolation, admin gating
- `phase4-integration.test.ts` (18) — integration flows
- `watchlist.test.ts` (15) — per-user data isolation, limits
- `research.test.ts` (21) — research tier access, teaser-only public
- `phase6-security.test.ts` (3) — COOKIE_SECRET boundary (64 chars)

### 5.4 Frontend lint ✅ PASS

```
oxlint: Found 0 warnings and 0 errors (71 files, 116 rules)
```

### 5.5 Frontend production build ✅ PASS

```
✓ built in 826ms
dist/assets/index-BAvUup3z.js   544.65 kB │ gzip: 148.00 kB
```

> [!NOTE]
> The bundle is 544 kB (gzip: 148 kB). Vite warns that chunks > 500 kB may benefit from dynamic `import()` code-splitting. This is a **performance warning only** — no security impact. Consider splitting the wallet/wagmi dependencies in a future optimization pass.

### 5.6 `node:worker_threads` externalization notice ⚠️ WARNING (Low)

```
[plugin rolldown:vite-resolve] Module "node:worker_threads" has been externalized for browser compatibility,
imported by "node_modules/ox/_esm/tempo/internal/virtualMasterPool.js"
```

A transitive dependency (`ox`) imports `node:worker_threads`, which Vite correctly externalizes. The build succeeds and the warning does not affect production correctness — the code path that uses `worker_threads` is not exercised in browser builds. No action required unless `ox` is updated.

### 5.7 `npm audit` — BLOCKED (no network in sandbox)

`npm audit` could not be run. This check requires network access to the npm registry. 

**Action required:** Run manually before production launch:
```bash
cd crypto-forever && npm audit --audit-level=moderate
cd backend && npm audit --audit-level=moderate
cd contracts && npm audit --audit-level=moderate
```

---

## 6. Deployment Readiness

### 6.1 `trustProxy: true` requires a real reverse proxy ⚠️ WARNING (Medium)

**File:** [`backend/src/index.ts:27`](backend/src/index.ts#L27)

```ts
const app = Fastify({
  logger: cfg.NODE_ENV !== 'test',
  trustProxy: true,
});
```

`trustProxy: true` causes Fastify to trust `X-Forwarded-For` and `X-Forwarded-Proto` headers. If the backend is exposed **directly to the internet** (not behind nginx/Caddy/Cloudflare), any client can forge their IP and spoof HTTPS.

**Requirement:** Deploy behind a trusted reverse proxy (nginx, Caddy, Cloudflare). The backend must bind to `127.0.0.1` (the default) and only accept connections from the proxy.

### 6.2 `HOST` default is `127.0.0.1` ✅ PASS

```ts
HOST: process.env['HOST'] ?? '127.0.0.1',
```

Backend binds to loopback by default — not publicly exposed. Production requires a reverse proxy to forward traffic. This is correct. ✅

### 6.3 Default BSC RPC (`bsc-dataseed.binance.org`) does not support `eth_getLogs` ⚠️ WARNING (Medium)

**File:** [`backend/.env.example`](backend/.env.example)

```
BSC_RPC_URL=https://bsc-dataseed.binance.org
```

The default public endpoint (`bsc-dataseed.binance.org`) is known to fail `eth_getLogs` requests used by the Admin Activity dashboard. The on-chain activity scanner (`agentIdActivity.ts`) correctly catches this and returns `rpcStatus: 'unavailable'` without crashing or fabricating data.

**Recommended production value:**
```
BSC_RPC_URL=https://bsc-rpc.publicnode.com
```
or any reliable dedicated BSC RPC endpoint.

### 6.4 Missing production environment variables ⚠️ WARNING (Medium)

The following variables **must** be set before production launch:

| Variable | Location | Requirement |
|---|---|---|
| `COOKIE_SECRET` | `backend/.env` | ≥ 64-char random hex — **fatal if missing** |
| `ADMIN_ADDRESSES` | `backend/.env` | Comma-separated admin wallet addresses |
| `CORS_ORIGINS` | `backend/.env` | Production frontend URL (e.g., `https://cryptoforever.app`) |
| `SIWE_DOMAIN` | `backend/.env` | Production domain (e.g., `cryptoforever.app`) |
| `SIWE_URI` | `backend/.env` | Production frontend origin URL |
| `BSC_RPC_URL` | `backend/.env` | Reliable BSC RPC (not `bsc-dataseed`) |
| `NODE_ENV` | `backend/.env` | `production` |
| `COOKIE_SECURE` | `backend/.env` | `true` (auto-set by NODE_ENV=production) |

### 6.5 Database backup strategy ⚠️ WARNING (Low)

SQLite `WAL` mode is correctly enabled (`PRAGMA journal_mode = WAL`). However, there is no documented automated backup strategy for the SQLite database (`backend/data/crypto_forever.db`).

The database contains:
- Active user sessions (recoverable via re-login)
- Posts and research content (recoverable if re-seeded)
- User watchlists (not recoverable without backup)

**Recommendation:** Schedule periodic `sqlite3 crypto_forever.db ".backup /backups/crypto_forever_$(date +%Y%m%d).db"` or use Litestream for continuous replication.

### 6.6 HTTPS requirement ✅ PASS (design-level)

The app enforces `COOKIE_SECURE=true` in production, which requires HTTPS for cookies to be sent. The reverse proxy (nginx/Caddy) must terminate TLS. No HTTP-only production deployment is possible without a startup crash. ✅

### 6.7 No hardcoded production credentials ✅ PASS

No IP addresses, database credentials, RPC auth tokens, or domain names are hardcoded in production source files. All are loaded from environment variables. ✅

---

## Critical Findings (Launch Blockers)

**None.** No critical or high-severity issues found.

---

## Recommended Fixes (Priority Order)

### P1 — Fix documentation inconsistency (Low, 1 line)

**File:** `backend/.env.example` line ~31  
**Fix:** Change `"minimum 32 chars"` to `"minimum 64 chars"` to match enforced validation in `env.ts:55`.

### P2 — Set production environment variables (Medium, operational)

Before launch: set `COOKIE_SECRET` (64+ chars), `ADMIN_ADDRESSES`, `CORS_ORIGINS`, `SIWE_DOMAIN`, `SIWE_URI`, `BSC_RPC_URL` (publicnode), `NODE_ENV=production`.

### P3 — Use a reliable BSC RPC in production (Medium, operational)

Replace `https://bsc-dataseed.binance.org` with `https://bsc-rpc.publicnode.com` or a dedicated RPC provider in the production `backend/.env`.

### P4 — Run `npm audit` before launch (Blocking only if critical CVEs found)

```bash
npm audit --audit-level=moderate     # root (frontend)
cd backend && npm audit --audit-level=moderate
cd contracts && npm audit --audit-level=moderate
```

### P5 — Set up SQLite backup (Low, operational)

Schedule automated SQLite backups for `backend/data/crypto_forever.db` before going live with real user data.

### P6 — Consider per-route stricter rate limit on `/api/auth/verify` (Low, optional enhancement)

Add a tighter per-IP limit (e.g., 10 req/min) on the SIWE verify endpoint to slow nonce exhaustion attacks beyond the global 100 req/min.

---

## Evidence Summary

| Check | File | Line(s) | Result |
|---|---|---|---|
| COOKIE_SECRET ≥ 64 (prod) | `backend/src/config/env.ts` | 55 | ✅ PASS |
| COOKIE_SECURE forced in prod | `backend/src/config/env.ts` | 98, 103 | ✅ PASS |
| Cookie HttpOnly + Signed + Secure + SameSite | `backend/src/routes/auth.ts` | 343–350 | ✅ PASS |
| Nonce 128-bit, 5-min TTL | `backend/src/services/nonceStore.ts` | 9, 25 | ✅ PASS |
| Nonce atomic single-use | `backend/src/services/nonceStore.ts` | 51–55 | ✅ PASS |
| Sig verified before nonce consume | `backend/src/routes/auth.ts` | 288–310 | ✅ PASS |
| Agent ID fail-closed on RPC error | `backend/src/routes/auth.ts` | 319–334 | ✅ PASS |
| Admin from server allowlist only | `backend/src/routes/auth.ts` | 337 | ✅ PASS |
| Admin gated routes | `backend/src/routes/posts.ts`, `research.ts`, `adminActivity.ts` | various | ✅ PASS |
| CORS allowlist, no wildcard | `backend/src/index.ts` | 36–50 | ✅ PASS |
| Null origin denied CORS | `backend/src/index.ts` | 39–41 | ✅ PASS |
| Rate limit 100 req/min global | `backend/src/index.ts` | 54–58 | ✅ PASS |
| Parameterized SQL only | all route files | — | ✅ PASS |
| Zod input validation on all routes | all route files | — | ✅ PASS |
| Draft content never leaked | `posts.ts`, `research.ts` | — | ✅ PASS |
| URL sanitization (no javascript:) | `posts.ts:440`, `research.ts:734` | 440, 734 | ✅ PASS |
| CSV injection neutralized | `adminActivity.ts` | 31–35 | ✅ PASS |
| No secrets in committed files | `.gitignore`, all `.env.example` | — | ✅ PASS |
| No frontend secret exposure | `src/lib/env.ts` | — | ✅ PASS |
| Ownable2Step (2-step owner transfer) | `CryptoForeverAgentHub.sol` | — | ✅ PASS |
| Non-payable contract | `CryptoForeverAgentHub.sol` | — | ✅ PASS |
| Registry validated at construction | `CryptoForeverAgentHub.sol` | — | ✅ PASS |
| Mainnet deploy guard | `contracts/scripts/deploy.ts` | 9–13 | ✅ PASS |
| Sybil-resistant endorsement | `CryptoForeverAgentHub.sol` | — | ✅ PASS |
| 127/127 backend tests pass | `backend/tests/` | — | ✅ PASS |
| 0 TypeScript errors (backend + frontend) | — | — | ✅ PASS |
| 0 lint warnings | — | — | ✅ PASS |
| Production build succeeds | `dist/` | — | ✅ PASS |
| `backend/.env.example` comment: "32 chars" | `backend/.env.example` | ~31 | ⚠️ WARNING |
| trustProxy requires real reverse proxy | `backend/src/index.ts` | 27 | ⚠️ WARNING |
| Default RPC fails `eth_getLogs` | `backend/.env.example` | — | ⚠️ WARNING |
| npm audit not run (no network) | — | — | ⚠️ BLOCKED |

---

*Audit performed in READ-ONLY mode. No files were modified. No contracts were deployed. No secrets were displayed.*
