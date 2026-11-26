# Phase 2A — Hosting Compatibility Report

**Project:** Crypto Forever  
**Repository:** https://github.com/CryptoForeverUpdates/crypto-forever  
**Audit Date:** 2026-11-27  
**Target Platforms:** Vercel (frontend) · Render (backend)  
**Mode:** READ-ONLY — no deployments, no accounts, no purchases

---

## Summary

| # | Check | Vercel | Render | Action Required |
|---|---|---|---|---|
| 1 | Frontend build & output | ✅ PASS | — | None |
| 2 | SPA routing fallback | ⚠️ WARNING | — | Add `vercel.json` |
| 3 | Backend start command & PORT | — | ✅ PASS | Set `HOST=0.0.0.0` |
| 4 | Health endpoint | — | ✅ PASS | None |
| 5 | API base URL (`VITE_API_URL`) | ✅ PASS | ✅ PASS | Set in Vercel env |
| 6 | Production CORS | ✅ PASS | ✅ PASS | Set `CORS_ORIGINS` |
| 7 | SIWE domain & URI | ⚠️ WARNING | ⚠️ WARNING | Set 4 env vars |
| 8 | Secure cookies & HTTPS | ✅ PASS | ✅ PASS | None (auto-enforced) |
| 9 | Cross-origin `credentials` | ⚠️ WARNING | ⚠️ WARNING | Requires `SameSite=None` |
| 10 | SQLite path & persistence | — | ⚠️ WARNING | Use Render Disk |
| 11 | Backup compatibility | — | ✅ PASS | Follow Backup Guide |
| 12 | Render free-tier sleep | — | 🔴 BLOCKER | Upgrade or use workaround |
| 13 | Required env vars | ✅ PASS | ✅ PASS | List in §13 |
| 14 | Node.js version | — | ✅ PASS | Specify `22.x` |
| 15 | Separate origin safety | ✅ PASS | ✅ PASS | Conditional on cookie fix |

**Blockers:** 1 (Render free tier sleep — SQLite data loss risk)  
**Warnings requiring config changes before launch:** 4

---

## 1. Frontend Build Command & Output Directory

**Status: ✅ PASS**

| Setting | Value | Verified In |
|---|---|---|
| Build command | `tsc -b && vite build` | [`package.json:7`](package.json#L7) |
| Output directory | `dist/` | Vite default |
| Framework preset | Vite (React) | [`vite.config.ts`](vite.config.ts) |

Vercel auto-detects Vite projects and sets build command and output directory automatically. No configuration file needed for the build step itself.

**Vercel settings to confirm in dashboard:**

```
Framework Preset:   Vite
Build Command:      tsc -b && vite build
Output Directory:   dist
Install Command:    npm install
Node.js Version:    20.x or 22.x
```

---

## 2. SPA Routing Fallback

**Status: ⚠️ WARNING**

The app uses a **custom SPA router** (`window.history.pushState`) with three real URL paths:

| Path | Section |
|---|---|
| `/` | Market (default) |
| `/premium` | Premium / Research |
| `/admin` | Admin Dashboard |

**File:** [`src/App.tsx`](src/App.tsx)

```ts
function sectionFromPath(pathname: string): AppSection {
  if (pathname === '/premium') return 'premium';
  if (pathname === '/admin') return 'admin';
  return 'market';
}
```

**Problem:** Vercel serves `dist/` as a static site. Direct navigation to `https://your-app.vercel.app/premium` or a hard refresh on `/admin` will return **404** because there is no `dist/premium/index.html` — Vite only emits one `index.html`.

**Fix required — create `vercel.json` in the project root:**

```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

This instructs Vercel to serve `index.html` for all unmatched paths, allowing the SPA router to handle them client-side.

> [!IMPORTANT]
> Without `vercel.json`, users who bookmark `/premium` or `/admin`, share a link, or reload the page will receive a 404 from Vercel.

---

## 3. Backend Start Command & PORT Binding

**Status: ✅ PASS** (with one required env var)

| Setting | Value | File |
|---|---|---|
| Build command | `npm run build` → `tsc` → `dist/` | [`backend/package.json:8`](backend/package.json#L8) |
| Start command | `npm run start` → `node dist/index.js` | [`backend/package.json:9`](backend/package.json#L9) |
| PORT | `process.env['PORT'] ?? 3001` | [`backend/src/config/env.ts:92`](backend/src/config/env.ts#L92) |
| HOST | `process.env['HOST'] ?? '127.0.0.1'` | [`backend/src/config/env.ts:93`](backend/src/config/env.ts#L93) |

**PORT is correctly read from the environment** — Render injects `PORT` automatically. ✅

**HOST requires a fix:** The default `127.0.0.1` (loopback) works behind a local reverse proxy but **will not work on Render**, which requires the process to listen on `0.0.0.0` (all interfaces) so its routing layer can reach it.

**Required Render environment variable:**

```
HOST=0.0.0.0
```

**Render service settings:**

```
Build Command:  cd backend && npm install && npm run build
Start Command:  cd backend && npm run start
Node.js:        22.x
```

---

## 4. Health Endpoint

**Status: ✅ PASS**

**File:** [`backend/src/index.ts`](backend/src/index.ts)

```ts
app.get('/api/health', async () => ({ status: 'ok', ts: new Date().toISOString() }));
```

Render's health check can be configured to `GET /api/health`. Response: `{ "status": "ok", "ts": "..." }`. No authentication required. ✅

**Render health check setting:**

```
Health Check Path:  /api/health
```

---

## 5. API Base URL Configuration

**Status: ✅ PASS**

All frontend API calls use:

```ts
const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';
```

Found in: [`src/hooks/useAuth.ts:23`](src/hooks/useAuth.ts#L23), `useSession.ts:15`, `useApiPosts.ts:22`, `useWatchlist.ts:22`, `AdminDashboard.tsx:34`, `AdminActivityDashboard.tsx:21`, `AdminResearchEditor.tsx:31`, `PremiumPage.tsx:24`, `ResearchSection.tsx:36`

The `VITE_API_URL` Vite environment variable is **baked into the bundle at build time** — set it to the Render backend URL in the Vercel project's environment variables **before building**.

**Required Vercel environment variable:**

```
VITE_API_URL=https://your-backend.onrender.com
```

> [!IMPORTANT]
> `VITE_API_URL` must be set **before** triggering the Vercel build. Changing it after deployment requires a rebuild. The variable is not read at runtime — it is substituted by Vite at build time.

---

## 6. Production CORS

**Status: ✅ PASS** (requires env var)

**File:** [`backend/src/index.ts`](backend/src/index.ts)

```ts
origin: (origin, cb) => {
  if (!origin) { cb(null, false); }
  else if (cfg.CORS_ORIGINS.includes(origin)) { cb(null, true); }
  else { cb(new Error(`CORS: origin '${origin}' not allowed`), false); }
},
credentials: true,
```

The allowlist is fully configurable via the `CORS_ORIGINS` environment variable (comma-separated). No code changes needed.

**Required Render environment variable:**

```
CORS_ORIGINS=https://your-app.vercel.app
```

> [!NOTE]
> If the Vercel URL changes (preview deployments, custom domain), `CORS_ORIGINS` must be updated and the Render service restarted. Consider setting both the preview and production URLs: `CORS_ORIGINS=https://crypto-forever.vercel.app,https://www.cryptoforever.app`

---

## 7. SIWE Domain & URI Configuration

**Status: ⚠️ WARNING**

The SIWE authentication protocol requires the **domain** and **URI** in the signed message to exactly match what the server expects. Both are configurable via environment variables.

**How the frontend builds the SIWE message** ([`src/hooks/useAuth.ts:88-89`](src/hooks/useAuth.ts#L88)):

```ts
const domain = nonceData.domain ?? window.location.hostname;  // e.g. "crypto-forever.vercel.app"
const uri    = nonceData.uri    ?? window.location.origin;    // e.g. "https://crypto-forever.vercel.app"
```

The `domain` and `uri` are **served by the backend** via `GET /api/auth/nonce` and must match the production frontend URL exactly.

**Required Render environment variables:**

```
SIWE_DOMAIN=crypto-forever.vercel.app
SIWE_URI=https://crypto-forever.vercel.app
```

> [!WARNING]
> If `SIWE_DOMAIN` / `SIWE_URI` do not match the frontend URL the user is visiting, every wallet sign-in will fail with "SIWE domain mismatch" or "SIWE URI mismatch". This is a **hard login blocker** if not set correctly before launch.

If a custom domain is used (e.g., `www.cryptoforever.app`), update these values to match.

---

## 8. Secure Cookies & HTTPS

**Status: ✅ PASS**

**File:** [`backend/src/config/env.ts:107`](backend/src/config/env.ts#L107)

```ts
COOKIE_SECURE: process.env['COOKIE_SECURE'] === 'true' || nodeEnv === 'production',
```

With `NODE_ENV=production`, `COOKIE_SECURE` is automatically forced to `true` — cookies are only sent over HTTPS. Render provides HTTPS termination at the proxy layer for all web services. No configuration needed. ✅

The startup guard also ensures the app crashes rather than running insecurely:

```ts
if (_config.NODE_ENV === 'production' && !_config.COOKIE_SECURE) {
  throw new Error('[config] FATAL: COOKIE_SECURE must be true in production.');
}
```

---

## 9. Cross-Origin Cookies & `SameSite` Requirement

**Status: ⚠️ WARNING — Action Required**

This is the most significant cross-cutting configuration requirement for separate-origin deployment.

**The setup:**
- Frontend: `https://crypto-forever.vercel.app` (Vercel)
- Backend: `https://your-backend.onrender.com` (Render)
- These are **different origins** (different eTLD+1)

**The problem:**
All authenticated API calls use `credentials: 'include'`:

```ts
fetch(`${API_BASE}/api/auth/session`, { credentials: 'include' })
```

Modern browsers (Chrome, Firefox, Safari) block cross-site cookies with `SameSite=Lax` or `SameSite=Strict`. With the default `SameSite=Lax`, **the session cookie will not be sent** on cross-origin requests, breaking all authenticated routes.

**Required fix — add to Render environment variables:**

```
COOKIE_SAME_SITE=none
```

This sets `Set-Cookie: ...; SameSite=None; Secure` which explicitly opts the cookie into cross-site credentialed requests. The `Secure` flag is already enforced by `NODE_ENV=production`.

> [!IMPORTANT]
> `SameSite=None` **requires** `Secure=true`. Both are already correctly enforced in production mode. The only change needed is adding `COOKIE_SAME_SITE=none` to Render.

> [!NOTE]
> `SameSite=None` cookies work in all modern browsers when `Secure` is set. iOS Safari 12 and older Android WebView have partial support — if these are a concern, consider serving frontend and backend from the same apex domain via subdomains (e.g., `app.cryptoforever.app` + `api.cryptoforever.app`) and using `SameSite=Lax` instead.

**Alternative (avoids SameSite=None entirely):** Deploy frontend and backend on the same apex domain using Vercel rewrites to proxy `/api/*` to Render. This keeps cookies first-party. See §15.

---

## 10. SQLite Database Path & Persistent Disk

**Status: ⚠️ WARNING**

**File:** [`backend/src/config/env.ts:94`](backend/src/config/env.ts#L94)

```ts
SQLITE_DB_PATH: process.env['SQLITE_DB_PATH'] ?? path.resolve(process.cwd(), 'data', 'crypto_forever.db'),
```

**The problem:** Render's filesystem is **ephemeral** by default. Every deploy, restart, or service sleep wipes the container filesystem. The `data/crypto_forever.db` file — which holds posts, research, watchlists, and sessions — will be lost on every redeploy without a Persistent Disk.

**Required: Render Persistent Disk**

Render offers a Persistent Disk add-on (paid) that mounts a durable volume at a specified path. The database path must be redirected to this mount point.

**Configuration steps (Render dashboard):**
1. Add a Persistent Disk to the backend service
2. Set Mount Path: `/data`
3. Add Render environment variable:
   ```
   SQLITE_DB_PATH=/data/crypto_forever.db
   ```

The backend will automatically create the file and all tables on first startup (`createTables` in `schema.ts`). ✅

> [!CAUTION]
> Do NOT deploy the backend on Render's free tier or without a Persistent Disk if you intend to retain user watchlists, posts, or research content. All data will be reset on every deploy or restart.

---

## 11. Backup Compatibility

**Status: ✅ PASS**

The backup strategy documented in [`backend/SQLITE_BACKUP_GUIDE.md`](backend/SQLITE_BACKUP_GUIDE.md) is fully compatible with Render Persistent Disk:

- **SQLite Online Backup API** (`sqlite3 ... ".backup ..."`) works while the server is running — no downtime needed
- **Litestream** can be run as a sidecar or separate Render background service, streaming WAL to S3/GCS in real time
- Render's SSH access allows manual `sqlite3` commands if needed

**Recommended Render backup approach:**

Option A — Litestream sidecar (modify start command):
```bash
litestream replicate -exec "node dist/index.js" -config /etc/litestream.yml
```

Option B — Scheduled cron job (Render Cron Job service):
```bash
sqlite3 /data/crypto_forever.db ".backup /data/backups/crypto_forever_$(date +%Y%m%d_%H%M%S).db"
```

---

## 12. Render Free Tier Sleep (Service Suspension)

**Status: 🔴 BLOCKER**

Render's free tier **suspends web services** after 15 minutes of inactivity. When the service wakes:
- Cold start takes ~30–60 seconds (Node.js, TypeScript compile not needed since we use pre-built `dist/`)
- **If no Persistent Disk is attached, the SQLite database is lost on sleep/wake**
- Session cookies set before sleep will be invalid after wake (new ephemeral DB = no sessions table rows)

**Impact on users:**
- Login attempts during cold start → timeout or error
- After wake with no disk → all sessions expired, all watchlists gone, all posts gone

**Required action before launch:**

| Requirement | Render Plan |
|---|---|
| No sleep / always-on | Render Starter plan (\$7/month) or higher |
| Persistent SQLite storage | Persistent Disk add-on (\$0.25/GB/month) |
| Minimum viable production | Starter + 1 GB Persistent Disk |

> [!CAUTION]
> Do not launch with a free-tier Render web service. The combination of sleep-on-idle and ephemeral filesystem will cause data loss and login failures in production.

---

## 13. Required Production Environment Variables

### Vercel (Frontend)

| Variable | Example Value | Purpose |
|---|---|---|
| `VITE_API_URL` | `https://your-backend.onrender.com` | Backend API base URL — baked into bundle at build time |

### Render (Backend)

| Variable | Example Value | Purpose | Required? |
|---|---|---|---|
| `NODE_ENV` | `production` | Enables production security guards | **Required** |
| `HOST` | `0.0.0.0` | Binds to all interfaces for Render routing | **Required** |
| `COOKIE_SECRET` | *(64+ char hex)* | HMAC signing secret for session cookies | **Required** (startup crash if missing) |
| `ADMIN_ADDRESSES` | `0xYourWallet` | Admin wallet allowlist | **Required** (admin inaccessible if missing) |
| `CORS_ORIGINS` | `https://crypto-forever.vercel.app` | Allowed browser origins | **Required** (all browser requests rejected) |
| `SIWE_DOMAIN` | `crypto-forever.vercel.app` | Expected domain in SIWE message | **Required** (login fails if wrong) |
| `SIWE_URI` | `https://crypto-forever.vercel.app` | Expected URI in SIWE message | **Required** (login fails if wrong) |
| `COOKIE_SAME_SITE` | `none` | Required for cross-origin cookies | **Required** (session cookies blocked without this) |
| `SQLITE_DB_PATH` | `/data/crypto_forever.db` | Path on Persistent Disk | **Required** (data lost without disk path) |
| `BSC_RPC_URL` | `https://bsc-rpc.publicnode.com` | BSC RPC for Agent ID verification | Recommended (default is publicnode) |
| `SESSION_TTL_HOURS` | `24` | Session expiry duration | Optional (default: 24h) |
| `PORT` | *(injected by Render)* | Listening port | Auto-injected — do not set manually |

---

## 14. Node.js Version Compatibility

**Status: ✅ PASS**

The backend uses `node:sqlite` (the built-in SQLite module), which requires **Node.js 22+**.

```ts
import { DatabaseSync } from 'node:sqlite';  // backend/src/db/schema.ts
```

**Required Render setting:**

```
Node.js Version: 22.x
```

Verify in the Render dashboard under "Settings → Environment → Node Version" or add a `.node-version` / `.nvmrc` file to the backend directory:

```
22
```

> [!WARNING]
> Node.js 20 and earlier do NOT include `node:sqlite`. Deploying on Node 20 will cause an immediate startup crash: `Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'node:sqlite'`. Always specify Node 22+.

---

## 15. Frontend & Backend on Separate Origins — Safety Assessment

**Status: ✅ PASS** (conditional on `SameSite=None` fix in §9)

Separate-origin deployment (`vercel.app` + `onrender.com`) is **safe and supported** provided:

1. ✅ CORS allowlist is set to the exact Vercel origin
2. ✅ `credentials: true` is set on the CORS plugin
3. ⚠️ `COOKIE_SAME_SITE=none` must be set (see §9)
4. ✅ `COOKIE_SECURE=true` is auto-enforced in production
5. ✅ SIWE domain/URI match the frontend origin

**Alternative — Proxy approach (eliminates SameSite=None):**

A Vercel rewrite can proxy all `/api/*` requests to Render, making cookies first-party:

Add to `vercel.json`:
```json
{
  "rewrites": [
    { "source": "/api/(.*)", "destination": "https://your-backend.onrender.com/api/$1" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

With this approach:
- Frontend URL: `https://crypto-forever.vercel.app`
- API calls: `https://crypto-forever.vercel.app/api/*` → proxied to Render
- Cookies are first-party → `SameSite=Lax` works
- `VITE_API_URL` can be left empty (uses relative `/api/...` paths — requires minor frontend refactor) or set to the Vercel URL itself

> [!NOTE]
> The proxy approach is cleaner from a security perspective (no `SameSite=None`) but adds Vercel edge latency to every API call. For a backend on a Render Standard plan with low latency, direct cross-origin is acceptable.

---

## 16. Any Other Platform-Specific Blockers

### Vercel

| Item | Status | Notes |
|---|---|---|
| Static site export | ✅ | Vite build outputs `dist/` — pure static hosting |
| No server runtime needed | ✅ | Frontend is a pure SPA — no SSR, no Vercel Functions |
| Build environment secrets | ✅ | `VITE_API_URL` set as Vercel env var, baked at build time |
| Edge network CDN | ✅ | Automatic — `dist/assets/` files are served from CDN |
| `dist/assets/index-BAvUup3z.js` size warning | ℹ️ | 544 kB (gzip 148 kB) — no Vercel blocker, performance concern only |

### Render

| Item | Status | Notes |
|---|---|---|
| Free tier sleep | 🔴 BLOCKER | Must use paid tier (Starter+) for production |
| Ephemeral filesystem | 🔴 BLOCKER | Must attach Persistent Disk for SQLite |
| `HOST=0.0.0.0` | ⚠️ WARNING | Required env var — not set by default |
| `node:sqlite` requires Node 22 | ⚠️ WARNING | Must specify `22.x` in Render settings |
| Zero-downtime deploys | ℹ️ | Render performs rolling deploys; SQLite WAL mode handles concurrent access |
| Monorepo structure | ℹ️ | Backend is in `backend/` subdirectory — set root directory to `backend/` in Render |

---

## Recommended Deployment Checklist

### Before First Deploy

- [ ] Create `vercel.json` with SPA routing rewrite (and optionally API proxy rewrite)
- [ ] Set `VITE_API_URL` in Vercel environment variables
- [ ] Upgrade Render backend to Starter plan (or equivalent)
- [ ] Add Render Persistent Disk, mount at `/data`
- [ ] Set all required Render environment variables (see §13)
- [ ] Confirm Node.js 22 is selected on Render
- [ ] Generate `COOKIE_SECRET` ≥ 64 chars: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

### After First Deploy

- [ ] Verify `GET /api/health` returns `{ "status": "ok" }` on the Render URL
- [ ] Verify CORS: open the Vercel frontend, check DevTools → Network for `Access-Control-Allow-Origin` header on API calls
- [ ] Test wallet login end-to-end (nonce → sign → session cookie set)
- [ ] Test `/premium` and `/admin` direct URL access (should load, not 404)
- [ ] Confirm session cookie shows `SameSite=None; Secure` in DevTools → Application → Cookies
- [ ] Set up Litestream or cron backup for `/data/crypto_forever.db`

---

*Report generated by READ-ONLY audit. No files were modified, no accounts created, no deployments performed.*
