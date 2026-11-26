# SECURITY REVIEW
**Crypto Forever — Backend & Frontend Security Audit**
*Last Updated: 2026-11-26T22:55 UTC+6 | Run 2 — Resumed from checkpoint*
*Scope: Static code analysis + integration test evidence + live API verification. This is NOT a professional penetration test.*

---

> [!WARNING]
> This review was performed by automated static code analysis and integration tests only. It is **not** a substitute for a professional security audit before public production launch.

---

## 1. Authentication — SIWE (Sign-In With Ethereum)

### 1.1 Nonce Management
**Status: PASS**

| Property | Implementation | Evidence |
|----------|---------------|---------|
| Nonce generation | `randomBytes(16).toString('hex')` — 128-bit entropy | `nonceStore.ts:25` |
| Nonce TTL | 5-minute expiry (`expires_at < Date.now()`) | `nonceStore.ts:60` |
| Single-use enforcement | Atomic `UPDATE SET used=1 WHERE used=0`; checks `result.changes === 0` for concurrent requests | `nonceStore.ts:65-68` |
| Nonce-to-address binding | Nonce stored with normalized `address.toLowerCase()`; lookup requires both address + nonce | `nonceStore.ts:51` |
| Replay attack prevention | Concurrent request consuming same nonce will get `changes === 0` → error thrown | `nonceStore.ts:65-68` |

### 1.2 Signature Verification
**Status: PASS**

- Uses `viem`'s `verifyMessage()` — well-audited cryptographic library
- SIWE message validates: domain, URI, chain ID (56 = BSC), nonce, issued-at
- Nonce consumed *after* successful verification (not before)
- Domain mismatch → reject (phishing protection)

### 1.3 Session Management
**Status: PASS**

| Property | Implementation |
|----------|---------------|
| Session ID | `randomBytes(16).toString('hex')` — 128-bit entropy |
| Storage | Server-side SQLite; session ID in cookie only |
| Cookie flags | HttpOnly ✅, Signed ✅, Secure (true in production) |
| SameSite | `lax` (dev), `strict` (recommended for production) |
| TTL | 24h default; configurable via `SESSION_TTL_HOURS` |
| Expiry check | `getSession()` checks `expires_at < Date.now()`; lazily deletes expired rows |
| Periodic cleanup | `purgeExpiredSessions()` runs every 30 minutes |
| Admin flag | Stored server-side in `sessions.is_admin` DB column; derived from `ADMIN_ADDRESSES` env var at login time — never from client input |

> [!NOTE]
> `COOKIE_SAME_SITE=strict` is recommended for production (stronger CSRF protection). Set in `backend/.env` before launch.

---

## 2. Authorization

### 2.1 Admin Route Protection
**Status: PASS**

- `requireAdmin` middleware: `if (!request.session.isAdmin) reply.code(403).send(...)`
- `isAdmin` is set server-side during SIWE verify: `adminSet.has(address.toLowerCase())`
- `ADMIN_ADDRESSES` read from environment variable only — never from frontend state
- Non-admin requests → HTTP 403 (not 401, so no session information leaks)
- Unauthenticated requests → HTTP 401 from `requireAuth` before `requireAdmin` runs

**Test Evidence:** `tests/admin-persistence.test.ts` — test 1: "blocks non-admin users with HTTP 403" (PASS)

### 2.2 Agent ID Gate
**Status: PASS**

- `requireAgentId` middleware: checks `request.session.agentIdHandle !== null`
- Agent ID handle verified on-chain during SIWE login via `balanceOf` + `handleOf`
- RPC failure → fail-closed: session created with `agentIdHandle: null` (no access)
- Research entries with `requires_agent_id = 0` bypass the gate (intentional public access)

**Test Evidence:** 5 RPC failure scenarios tested in `tests/auth.test.ts` and `tests/phase4-agentid.test.ts` — all PASS

---

## 3. Input Validation & Injection

### 3.1 SQL Injection
**Status: PASS**

All database queries use prepared statements via `node:sqlite`'s `db.prepare().run(...)` / `.get(...)` / `.all(...)`. No string concatenation or template literal SQL queries found.

### 3.2 XSS — React Output Escaping
**Status: PASS**

React's JSX escapes all dynamic values by default. No `dangerouslySetInnerHTML` usage found in the codebase.

### 3.3 XSS — URL Injection
**Status: PASS**

`SafeUrlSchema` (in `src/utils/urlSafety.ts`) rejects `javascript:` and `data:` protocol URLs before they reach `<a href>` or `<img src>`. Applied to image URLs and source URLs in posts and events.

### 3.4 XSS — Full Source Scan (Run 2)
**Status: PASS**

PowerShell `Select-String` scan of all `.tsx` and `.ts` files under `src/` for `dangerouslySetInnerHTML`, `.innerHTML =`, and `eval(` returned **0 matches**. No XSS vectors found in source.

### 3.4 Zod Input Validation
**Status: PASS**

All admin write endpoints use Zod schemas:
- `POST /api/admin/posts` — `CreatePostBody` schema
- `PATCH /api/admin/posts/:id` — `PatchPostBody` schema
- `POST /api/admin/research` — `CreateResearchBody` schema
- `PATCH /api/admin/research/:slug` — `PatchResearchBody` schema
- `GET /api/admin/agent-id-activity` — `QuerySchema` with enum validation

### 3.5 CSV Formula Injection
**Status: PASS**

`escapeCsvCell()` in `adminActivity.ts`:
- Checks if the value starts with `=`, `+`, `-`, or `@`
- Prefixes with a single quote `'` to neutralize spreadsheet formula execution
- Also doubles internal `"` characters for CSV compliance

---

## 4. Network & Transport

### 4.1 CORS
**Status: PASS**

- Explicit origin allowlist (not wildcard `*`)
- `null` Origin header → no CORS headers added (protects against sandboxed iframe attacks)
- Disallowed origins receive `Error: CORS: origin '...' not allowed`
- `credentials: true` only for allowlisted origins

**Test Evidence:** `tests/cors.test.ts` — 6 tests, all PASS

### 4.2 Rate Limiting
**Status: PASS**

Global rate limit: 100 requests per minute per IP via `@fastify/rate-limit`. Applies to all routes including auth endpoints, preventing brute-force nonce requests and login attempts.

### 4.3 TrustProxy
**Status: NOTE**

`trustProxy: true` is set in Fastify. In production, ensure the server sits behind nginx/Caddy — do not expose Fastify directly to the internet, as trust proxy allows `X-Forwarded-For` spoofing if no proxy is present.

---

## 5. Secrets Management

### 5.1 `.gitignore`
**Status: PASS**

- `backend/.env` → excluded ✅
- `.env` and `.env.*` → excluded ✅
- `.env.example` → committed (safe, contains no secrets) ✅
- `node_modules/` → excluded ✅
- `dist/` → excluded ✅
- `backend/data/` → **excluded ✅ (added in Run 2)**

### 5.2 Cookie Secret
**Status: WARNING**

- In development, if `COOKIE_SECRET` is unset, a random ephemeral secret is generated
- In production, `loadEnv()` throws if `COOKIE_SECRET` is shorter than 32 characters
- **Action required:** Set a strong `COOKIE_SECRET` (64+ hex chars) in `backend/.env` before launch

### 5.3 Console Logging
**Status: PASS**

No wallet addresses, session IDs, nonces, or private keys are logged at any level in the production code paths. Debug logs (`[config] WARNING`, `[auth/verify]`, `[agentIdActivity]`) log error types but not sensitive values.

---

## 6. Error Handling

**Status: PASS**

Production error handler (`index.ts`) returns generic `"Internal server error."` for unhandled exceptions — does not leak stack traces or internal details to clients. Full details available in server logs.

---

## 7. Dependency Security

**Status: BLOCKED (no network access)**

`npm audit` could not be run in the sandbox environment (no access to npmjs registry). Key dependencies in use:

| Package | Purpose | Known Status |
|---------|---------|-------------|
| `viem` | SIWE signature verification | Widely audited, actively maintained |
| `fastify` v5 | HTTP server | Actively maintained, security-focused |
| `@fastify/cookie` | Cookie signing | Official Fastify plugin |
| `@fastify/cors` | CORS | Official Fastify plugin |
| `@fastify/rate-limit` | Rate limiting | Official Fastify plugin |
| `zod` | Input validation | Widely used, stable |

**Action required:** Run `npm audit --audit-level=high` (frontend + backend) with network access before production launch. Fix any high or critical findings.

---

## 8. Security Checklist

| Item | Status | Priority |
|------|--------|----------|
| SQL injection (prepared statements) | ✅ PASS | — |
| XSS (React escaping + SafeUrlSchema) | ✅ PASS | — |
| CSRF (SameSite cookie) | ✅ PASS | — |
| CORS allowlist | ✅ PASS | — |
| Rate limiting on auth endpoints | ✅ PASS | — |
| Nonce single-use (atomic update) | ✅ PASS | — |
| Session TTL enforced server-side | ✅ PASS | — |
| Admin auth server-side only | ✅ PASS | — |
| Agent ID fail-closed on RPC error | ✅ PASS | — |
| CSV formula injection protection | ✅ PASS | — |
| HttpOnly cookies | ✅ PASS | — |
| Signed cookies | ✅ PASS | — |
| COOKIE_SECURE=true in production | ✅ PASS (auto) | — |
| Error response sanitization | ✅ PASS | — |
| `.env` excluded from git | ✅ PASS | — |
| `backend/data/` excluded from git | ⚠️ GAP | **HIGH — fix before push** |
| `COOKIE_SECRET` configured | ⚠️ WARNING | **HIGH — set before launch** |
| `COOKIE_SAME_SITE=strict` in prod | ⚠️ RECOMMENDED | Medium |
| `npm audit` for CVEs | 🔵 BLOCKED | High — run before launch |
| Professional penetration test | 🔵 NOT TESTED | Recommended before launch |

---

## 9. Limitations of This Review

This review was performed by automated static analysis and integration test inspection. The following were **not** performed:

- Dynamic application security testing (DAST)
- Penetration testing
- Dependency vulnerability scanning (`npm audit` required network)
- Third-party smart contract audit
- Review of the SPACE ID `HandleRegistry` contract (external dependency)
- Authentication flow testing with a real Binance Wallet (requires MetaMask/Binance Wallet)

A professional security audit by an independent firm is **strongly recommended** before accepting real users or funds.

## 10. Run 2 Additions (2026-11-26)
