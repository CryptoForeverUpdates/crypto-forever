# Phase 2B — Render Preview Deployment Guide

**Project:** Crypto Forever  
**Repository:** https://github.com/CryptoForeverUpdates/crypto-forever  
**Date:** 2026-11-27  
**Purpose:** Step-by-step guide to deploy a **FREE PREVIEW** of Crypto Forever on Render.

> [!IMPORTANT]
> **This is a preview deployment guide only.**  
> The free tier uses an **ephemeral SQLite database** — all data (sessions, watchlists, posts) resets on every restart or redeploy. This is intentional and documented. Do not store real user data in preview mode. For persistent production storage, see §8 (Future Production Path).

---

## What This Guide Creates

| Service | Platform | Plan | URL Pattern |
|---|---|---|---|
| Frontend (React SPA) | Render Static Site | Free | `https://crypto-forever-frontend.onrender.com` |
| Backend (Fastify API) | Render Web Service | Free | `https://crypto-forever-api.onrender.com` |

**Free tier limitations (must acknowledge before proceeding):**

| Limitation | Impact |
|---|---|
| Backend sleeps after 15 min inactivity | First request after sleep takes 30–60 s (cold start) |
| Ephemeral filesystem | All database data lost on every restart/redeploy |
| No custom domain | URLs end in `.onrender.com` |
| Shared CPU/RAM | Suitable for demos, not production traffic |

---

## Files Created in This Phase

| File | Purpose |
|---|---|
| [`public/_redirects`](public/_redirects) | SPA routing fallback for Render Static Site |
| [`backend/.node-version`](backend/.node-version) | Pins Node.js 22 for `node:sqlite` compatibility |
| [`render.yaml`](render.yaml) | Render Blueprint IaC — defines both services with placeholders |

---

## Pre-Deployment Checklist

Before creating services on Render:

- [ ] Render account created at https://render.com (free, no credit card required for static + web service)
- [ ] GitHub repository connected to Render
- [ ] `COOKIE_SECRET` generated: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- [ ] Admin wallet address(es) ready (lowercase `0x...` format)
- [ ] All files in this phase committed and pushed to GitHub `main`

---

## Step 1 — Deploy the Backend (Web Service)

### 1a. Create via Render Dashboard

1. Render dashboard → **New** → **Web Service**
2. Connect your GitHub repo: `CryptoForeverUpdates/crypto-forever`
3. Configure:

| Setting | Value |
|---|---|
| **Name** | `crypto-forever-api` |
| **Region** | Oregon (or closest) |
| **Root Directory** | `backend` |
| **Runtime** | Node |
| **Build Command** | `npm ci && npm run build` |
| **Start Command** | `npm run start` |
| **Plan** | Free |
| **Node Version** | `22` (auto-detected from `backend/.node-version`) |
| **Health Check Path** | `/api/health` |

### 1b. Set Environment Variables

Set these in **Render dashboard → Environment** after creating the service. **Never put real secrets in `render.yaml`.**

| Variable | Value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Enables all security guards |
| `HOST` | `0.0.0.0` | Required — Render routes to all interfaces |
| `COOKIE_SECRET` | *(your 64-char hex)* | Mark as **Secret** in Render dashboard |
| `COOKIE_SAME_SITE` | `none` | Required for cross-origin preview cookies |
| `CORS_ORIGINS` | *(set after frontend is created — Step 2)* | Frontend Render URL |
| `SIWE_DOMAIN` | *(set after frontend is created — Step 2)* | Frontend hostname only |
| `SIWE_URI` | *(set after frontend is created — Step 2)* | Frontend full origin URL |
| `ADMIN_ADDRESSES` | *(your wallet address, lowercase)* | Leave blank to disable admin |
| `BSC_RPC_URL` | `https://bsc-rpc.publicnode.com` | Public, no key required |
| `AGENT_ID_REGISTRY_ADDRESS` | `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` | Official SPACE ID registry |
| `SQLITE_DB_PATH` | `./data/crypto_forever.db` | Ephemeral — resets on restart |
| `SESSION_TTL_HOURS` | `24` | Optional |

> [!CAUTION]
> Do **not** set `PORT` manually. Render injects it automatically and the app reads `process.env['PORT']`. Setting it manually may cause the service to bind to the wrong port and fail health checks.

### 1c. Verify Backend Health

After the first deploy succeeds, visit:

```
https://crypto-forever-api.onrender.com/api/health
```

Expected response:
```json
{ "status": "ok", "ts": "2026-11-27T00:00:00.000Z" }
```

Note the full backend URL — you will need it for Step 2.

---

## Step 2 — Deploy the Frontend (Static Site)

### 2a. Create via Render Dashboard

1. Render dashboard → **New** → **Static Site**
2. Connect the same GitHub repo
3. Configure:

| Setting | Value |
|---|---|
| **Name** | `crypto-forever-frontend` |
| **Region** | Oregon (or closest) |
| **Root Directory** | *(leave blank — project root)* |
| **Build Command** | `npm ci && npm run build` |
| **Publish Directory** | `dist` |
| **Plan** | Free |

### 2b. Set Frontend Environment Variables

| Variable | Value | Notes |
|---|---|---|
| `VITE_API_URL` | `https://crypto-forever-api.onrender.com` | Backend URL from Step 1 — **baked into bundle at build time** |

> [!IMPORTANT]
> `VITE_API_URL` is substituted by Vite at **build time**, not runtime. If you change this value later, you must trigger a new build/deploy for it to take effect.

### 2c. SPA Routing

Render Static Sites support SPA routing via two mechanisms:

**Mechanism 1 — `public/_redirects` file (already created):**

[`public/_redirects`](public/_redirects):
```
/* /index.html 200
```

Vite automatically copies all files from `public/` to `dist/` at build time, so `dist/_redirects` will be present after every build. This tells Render to serve `index.html` for all unmatched paths with a 200 (not a redirect), enabling the SPA router to handle `/premium` and `/admin` on the client side.

**Mechanism 2 — Render dashboard route (backup):**

In the Static Site settings → **Routes** tab:
```
Source:      /*
Destination: /index.html
Type:        Rewrite
```

Both mechanisms are equivalent. The `_redirects` file takes effect without dashboard configuration.

**What this fixes:** Without SPA fallback, a user who navigates directly to `https://crypto-forever-frontend.onrender.com/premium` or reloads the browser on `/admin` would receive a 404. With the rewrite, Render serves `index.html` and the React router parses the path client-side.

### 2d. Update Backend Environment Variables

After the frontend URL is confirmed, go back to the **backend** service and update:

| Variable | Value |
|---|---|
| `CORS_ORIGINS` | `https://crypto-forever-frontend.onrender.com` |
| `SIWE_DOMAIN` | `crypto-forever-frontend.onrender.com` |
| `SIWE_URI` | `https://crypto-forever-frontend.onrender.com` |

Then click **Save Changes** — Render will restart the backend automatically.

---

## Step 3 — Authentication Configuration

### 3.1 Why `SameSite=None` is Required

The frontend (`crypto-forever-frontend.onrender.com`) and backend (`crypto-forever-api.onrender.com`) are **different subdomains with different eTLD+1** in Render's routing — the browser treats them as cross-site origins.

All authenticated API calls use `credentials: 'include'`:
```ts
fetch(`${API_BASE}/api/auth/session`, { credentials: 'include' })
```

Modern browsers block `SameSite=Lax` and `SameSite=Strict` cookies on cross-site credentialed requests. Setting `COOKIE_SAME_SITE=none` opts the cookie into cross-site requests.

**Security properties preserved with `SameSite=None`:**

| Property | Status | Evidence |
|---|---|---|
| `HttpOnly` | ✅ Always set | `auth.ts:344` — `httpOnly: true` |
| `Secure` | ✅ Forced in production | `env.ts:107` — forced when `NODE_ENV=production` |
| `Signed` (HMAC) | ✅ Always set | `auth.ts:345` — `signed: true` |
| `SameSite=None` | ✅ Explicitly configured | `COOKIE_SAME_SITE=none` env var |
| CORS allowlist | ✅ Exact origin match | `index.ts` — no wildcard |
| CSRF protection | ✅ Via CORS + SameSite | Cross-origin non-credentialed requests blocked |

> [!NOTE]
> `SameSite=None` does **not** weaken authentication. It allows the browser to send the cookie on cross-origin credentialed requests — which is exactly what `credentials: 'include'` requires. Without it, the cookie is never sent and authentication is broken. The security model is preserved by `HttpOnly` (no JS access), `Secure` (HTTPS only), and the signed HMAC (tamper detection).

### 3.2 SIWE Domain / URI Matching

The SIWE nonce endpoint returns the server-configured domain and URI:

```ts
// routes/auth.ts — GET /api/auth/nonce response:
{ nonce, domain: cfg.SIWE_DOMAIN, uri: cfg.SIWE_URI, ... }
```

The frontend uses these values directly in the SIWE message it asks the user to sign:

```ts
// hooks/useAuth.ts:88-89
const domain = nonceData.domain ?? window.location.hostname;
const uri    = nonceData.uri    ?? window.location.origin;
```

The backend then validates that the signed message contains exactly these values:
```ts
// routes/auth.ts:267-279
if (parsed.domain !== cfg.SIWE_DOMAIN) → 400 "SIWE domain mismatch"
if (parsed.uri    !== cfg.SIWE_URI)    → 400 "SIWE URI mismatch"
```

**For the preview deployment:**
- `SIWE_DOMAIN` must equal `crypto-forever-frontend.onrender.com` (the hostname the user visits)
- `SIWE_URI` must equal `https://crypto-forever-frontend.onrender.com` (the full origin)

If either value is wrong, **every wallet sign-in fails** with an HTTP 400 error — this is intentional (domain-binding prevents phishing attacks).

---

## Step 4 — Database: Ephemeral SQLite (Preview Only)

### 4.1 What "Ephemeral" Means in Practice

| Event | Database Outcome |
|---|---|
| New deployment pushed | ✅ Fresh DB created, seed data loaded |
| Render free tier sleep + wake | ✅ DB survives (stays in memory/disk until container recycled) |
| Container restart (crash, out-of-memory) | ❌ DB lost — fresh DB created on next start |
| Manual restart from Render dashboard | ❌ DB lost — fresh DB created on next start |
| Render maintenance/scaling event | ❌ DB may be lost |

### 4.2 Auto-Seed on First Start

The app auto-creates all tables and loads demo seed data on every fresh start:

**File:** [`backend/src/db/schema.ts`](backend/src/db/schema.ts)

```ts
export function createTables(db: DatabaseSync): void {
  db.exec(`...CREATE TABLE IF NOT EXISTS posts...`);
  seedPostsIfEmpty(db);     // 3 demo posts auto-created if table empty
  seedResearchIfEmpty(db);  // 1 sample research briefing auto-created
}
```

After every restart, the preview will have:
- 3 demo posts (BNB Hackathon, Agent ID explainer, DeFi overview)
- 1 sample research briefing (`[Sample]` label)
- 0 user sessions (all users must re-login)
- 0 watchlists

### 4.3 Preview-Safe Behavior

✅ The app is architecturally safe for ephemeral preview use:
- Sessions expire and are recreated — users re-login after a restart
- Watchlists are user-specific and low-stakes
- Admin-created posts can be re-added after restart
- No financial transactions, no payment data, no PII collected

> [!CAUTION]
> **Never store real user data in preview mode.** Inform any testers that all data (watchlists, sessions) resets on restart. This is documented and expected behavior.

### 4.4 Future Production Path (PostgreSQL)

For a durable production deployment, the recommended migration path is:

1. Replace `node:sqlite` with [`pg`](https://www.npmjs.com/package/pg) (PostgreSQL client)
2. Use Render's managed **PostgreSQL** database service (starting at \$7/month)
3. Update all `db.prepare(...).run(...)` calls to `await pool.query(...)` syntax
4. Add a migration tool (e.g., [Flyway](https://flywaydb.org/), [db-migrate](https://db-migrate.readthedocs.io/))

Alternatively, for SQLite in production: attach a **Render Persistent Disk** (see Phase 2A report §10) and set:
```
SQLITE_DB_PATH=/data/crypto_forever.db
```

The database schema (`schema.ts`) already supports `SQLITE_DB_PATH` as an environment variable — no code changes needed for the persistent disk path.

---

## Step 5 — Alternative: Deploy via Render Blueprint (`render.yaml`)

The [`render.yaml`](render.yaml) file at the project root defines both services as a Render Blueprint.

**How to use:**
1. Push the committed `render.yaml` to GitHub
2. Render dashboard → **New** → **Blueprint**
3. Connect the repository
4. Render creates both services from the YAML
5. **Important:** Update all `REPLACE_WITH_*` placeholder values in Render dashboard after creation

> [!WARNING]
> `render.yaml` contains only placeholders for secrets — never real credentials. The `COOKIE_SECRET` placeholder `REPLACE_WITH_64_CHAR_HEX_SECRET` will cause a startup crash until replaced with a real 64-char hex value. This is intentional — the app refuses to start in production with a weak or missing secret.

---

## Step 6 — Verification After Deployment

Run these checks after both services are live:

### Backend health
```bash
curl https://crypto-forever-api.onrender.com/api/health
# Expected: {"status":"ok","ts":"..."}
```

### CORS preflight
```bash
curl -X OPTIONS https://crypto-forever-api.onrender.com/api/auth/nonce \
  -H "Origin: https://crypto-forever-frontend.onrender.com" \
  -H "Access-Control-Request-Method: GET" -v 2>&1 | grep -i "access-control"
# Expected: Access-Control-Allow-Origin: https://crypto-forever-frontend.onrender.com
```

### Browser checks (DevTools)
1. Open `https://crypto-forever-frontend.onrender.com`
2. DevTools → **Network** → click any API call → **Response Headers**:
   - `Access-Control-Allow-Origin: https://crypto-forever-frontend.onrender.com` ✅
3. After wallet sign-in → DevTools → **Application** → **Cookies**:
   - `crypto_forever_session` cookie: `HttpOnly` ✅, `Secure` ✅, `SameSite: None` ✅
4. Navigate directly to `/premium` and `/admin` — should load (not 404) ✅

---

## Step 7 — Configuration Test

The existing backend test suite validates all security invariants including COOKIE_SECRET minimum length, Agent ID fail-closed behavior, CORS enforcement, and session handling.

**Test results (verified locally before this deployment):**

```
Test Files  10 passed (10)
      Tests  127 passed (127)
```

No new configuration-specific tests are needed — the existing suite covers:
- `tests/cors.test.ts` (6) — CORS allowlist, null-origin denial
- `tests/auth.test.ts` (22) — SIWE flow, fail-closed Agent ID, session creation
- `tests/phase6-security.test.ts` (3) — COOKIE_SECRET ≥ 64 chars boundary

---

## Step 8 — Required Environment Variable Reference

### Backend (Render Web Service)

| Variable | Required | Preview Value | Production Value |
|---|---|---|---|
| `NODE_ENV` | ✅ | `production` | `production` |
| `HOST` | ✅ | `0.0.0.0` | `0.0.0.0` |
| `COOKIE_SECRET` | ✅ | *64-char hex (secret)* | *64-char hex (secret)* |
| `COOKIE_SAME_SITE` | ✅ | `none` | `none` (cross-origin) or `lax` (same-domain proxy) |
| `CORS_ORIGINS` | ✅ | `https://FRONTEND.onrender.com` | `https://yourdomain.com` |
| `SIWE_DOMAIN` | ✅ | `FRONTEND.onrender.com` | `yourdomain.com` |
| `SIWE_URI` | ✅ | `https://FRONTEND.onrender.com` | `https://yourdomain.com` |
| `ADMIN_ADDRESSES` | ⚠️ | `0xYourWallet` | `0xYourWallet` |
| `BSC_RPC_URL` | — | `https://bsc-rpc.publicnode.com` | Dedicated RPC endpoint |
| `SQLITE_DB_PATH` | — | `./data/crypto_forever.db` | `/data/crypto_forever.db` (Persistent Disk) |
| `SESSION_TTL_HOURS` | — | `24` | `24` |
| `PORT` | ❌ Do not set | Injected by Render | Injected by Render |

### Frontend (Render Static Site)

| Variable | Required | Preview Value | Production Value |
|---|---|---|---|
| `VITE_API_URL` | ✅ | `https://crypto-forever-api.onrender.com` | `https://api.yourdomain.com` |

---

## Summary of Changes Made

| File | Type | Change |
|---|---|---|
| [`public/_redirects`](public/_redirects) | **New** | SPA routing fallback for Render Static Site |
| [`backend/.node-version`](backend/.node-version) | **New** | Pins Node.js 22 (required for `node:sqlite`) |
| [`render.yaml`](render.yaml) | **New** | Render Blueprint IaC — both services, placeholders only |

**No existing source files were modified.**  
**No secrets were added.**  
**No production `.env` files were changed.**  
**No deployments were performed.**
