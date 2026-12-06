# Render Preview Deployment Guide

**Project:** Crypto Forever
**Repository:** https://github.com/CryptoForeverUpdates/crypto-forever
**Purpose:** Step-by-step guide to configure a **FREE PREVIEW** deployment on Render.

> [!IMPORTANT]
> **This is a PREVIEW deployment guide only — NOT a production-ready setup.**
> The Render free tier uses an **ephemeral SQLite filesystem** — all data (sessions,
> watchlists, Events & News posts, site settings, and Telegram sync state/logs) resets on
> every restart, redeploy, or 15-minute inactivity sleep/wake cycle. Do **not** rely on
> Render Free SQLite for persistent user data. See [docs/HACKATHON_READINESS.md](docs/HACKATHON_READINESS.md)
> for required persistent disk or PostgreSQL decisions.

> [!CAUTION]
> **COOKIE_SECRET must be set by a responsible adult.**
> This value is a production cryptographic secret. It must be generated locally,
> entered directly into the Render dashboard as a Secret Variable, and never
> shared in chat, email, or committed to source control.

---

## Overview: What This Deployment Creates

| Service | Type | Plan | URL Pattern |
|---|---|---|---|
| `crypto-forever-api` | Render Web Service (Node.js) | Free | `https://crypto-forever-api.onrender.com` |
| `crypto-forever-frontend` | Render Static Site | Free | `https://crypto-forever-frontend.onrender.com` |

**Free-tier limitations (acknowledge before proceeding):**

| Limitation | Impact |
|---|---|
| Backend sleeps after 15 min inactivity | First request after sleep takes 30–60 s |
| Ephemeral filesystem | **All database data lost on every restart/redeploy** |
| No persistent disk on free tier | SQLite lives in container RAM/disk — not durable |
| Cold start on wake | SIWE login during cold start may time out |
| No custom domain | URLs end in `.onrender.com` |

---

## Files Created in This Phase

| File | Purpose |
|---|---|
| [`public/_redirects`](public/_redirects) | SPA fallback: all paths → `index.html 200` |
| [`backend/.node-version`](backend/.node-version) | Pins Node.js 22 (required for `node:sqlite`) |
| [`render.yaml`](render.yaml) | Render Blueprint IaC — both services, placeholders only |

---

## Pre-Deployment Checklist

Before opening Render:

- [ ] GitHub account: `CryptoForeverUpdates` with the repo connected
- [ ] Render account created at https://render.com (free, no credit card for static + web service)
- [ ] Target release commit pushed cleanly to `main` on GitHub
- [ ] `COOKIE_SECRET` **generated offline** by an authorized owner:
  ```
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
  Result will be a 64-character hex string. Store it securely — do not share it.
- [ ] Your admin wallet address ready in lowercase `0x...` format
- [ ] You understand all SQLite data resets on restart/sleep in Free tier — this preview setup is non-persistent

---

## Step 1 — Deploy the Backend (Web Service)

> **Deploy backend FIRST.** The frontend needs the backend URL to build correctly.

### 1a. Create via Render Dashboard

1. Render dashboard → **New** → **Web Service**
2. Connect GitHub repo: `CryptoForeverUpdates/crypto-forever`
3. Configure:

| Setting | Value |
|---|---|
| **Name** | `crypto-forever-api` |
| **Region** | Oregon (US West) |
| **Root Directory** | `backend` |
| **Runtime** | Node |
| **Build Command** | `npm ci && npm run build` |
| **Start Command** | `npm run start` |
| **Plan** | Free |
| **Health Check Path** | `/api/health` |

> Node.js 22 is auto-detected from `backend/.node-version`. Verify in
> **Settings → Environment → Node Version** after creation.

### 1b. Set Environment Variables

Set in **Render dashboard → Environment** after the service is created.
**Never put real secrets in `render.yaml` or any file committed to GitHub.**

#### ① Required — set before first deploy

| Variable | Value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Enables all production security guards |
| `HOST` | `0.0.0.0` | Required — Render routes to all interfaces |
| `COOKIE_SECRET` | *(your 64-char hex)* | Mark as **Secret** in Render dashboard. App crashes if missing. |
| `COOKIE_SAME_SITE` | `none` | Required for cross-origin cookies (see §4) |
| `SESSION_TTL_HOURS` | `24` | Session expiry in hours |
| `BSC_RPC_URL` | `https://bsc-rpc.publicnode.com` | Pre-set in render.yaml — verify |
| `AGENT_ID_REGISTRY_ADDRESS` | `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` | Pre-set in render.yaml — verify |
| `SQLITE_DB_PATH` | `./data/crypto_forever.db` | Pre-set — ephemeral on free tier |
| `ADMIN_ADDRESSES` | *(PLACEHOLDER: your lowercase `0x...` wallet)* | Optional — empty denies all admin access (`403`). Set only trusted admin wallet addresses. |
| `TELEGRAM_BOT_TOKEN` | *(PLACEHOLDER: optional BotFather token)* | Optional — only needed if enabling Telegram media proxy (`/api/media/telegram/:fileId`). |
| `TELEGRAM_WEBHOOK_SECRET` | *(PLACEHOLDER: optional secret token)* | Optional — required alongside `TELEGRAM_ALLOWED_CHANNEL_ID` for `/api/telegram/webhook`. |
| `TELEGRAM_ALLOWED_CHANNEL_ID` | *(PLACEHOLDER: optional `-100...` channel ID)* | Optional — restricts webhook sync strictly to one authorized channel. |

#### ② Required — set AFTER the frontend URL is known (Step 3)

| Variable | Value | Notes |
|---|---|---|
| `CORS_ORIGINS` | `https://crypto-forever-frontend.onrender.com` | Exact frontend URL |
| `SIWE_DOMAIN` | `crypto-forever-frontend.onrender.com` | Hostname only — no `https://` |
| `SIWE_URI` | `https://crypto-forever-frontend.onrender.com` | Full origin URL |

> [!WARNING]
> `CORS_ORIGINS`, `SIWE_DOMAIN`, and `SIWE_URI` **must match the frontend URL exactly**.
> Even a trailing slash difference causes login to fail with a SIWE domain/URI mismatch error.

#### ③ Auto-injected by Render — do NOT set manually

| Variable | Injected by Render |
|---|---|
| `PORT` | Render sets this automatically. Setting it manually may break routing. |

### 1c. Verify Backend Health

After the first deploy completes, open:

```
https://crypto-forever-api.onrender.com/api/health
```

Expected response:
```json
{ "status": "ok", "ts": "2026-11-27T..." }
```

If the response takes 30–60 s, the service was asleep — wait and retry.
If it returns an error, check **Render → Logs** for the startup crash reason.

**Most common crash reasons:**
| Error in logs | Fix |
|---|---|
| `FATAL: COOKIE_SECRET must be set` | Set `COOKIE_SECRET` in Render dashboard (64+ char hex) |
| `FATAL: COOKIE_SECURE must be true` | Set `NODE_ENV=production` |
| `Error [ERR_MODULE_NOT_FOUND]: node:sqlite` | Node.js < 22 selected — verify `.node-version` or Render setting |
| `listen EADDRINUSE` | PORT conflict — do NOT set `PORT` manually |
| `listen EADDRNOTAVAIL` | `HOST` not `0.0.0.0` — verify env var |

---

## Step 2 — Note the Backend URL

After the backend service is live:

```
https://crypto-forever-api.onrender.com
```

You will need this URL in Step 3 (frontend build) and Step 4 (CORS/SIWE config).

---

## Step 3 — Deploy the Frontend (Static Site)

### 3a. Create via Render Dashboard

1. Render dashboard → **New** → **Static Site**
2. Connect same GitHub repo: `CryptoForeverUpdates/crypto-forever`
3. Configure:

| Setting | Value |
|---|---|
| **Name** | `crypto-forever-frontend` |
| **Region** | Oregon (US West) |
| **Root Directory** | *(leave empty — repo root)* |
| **Build Command** | `npm ci && npm run build` |
| **Publish Directory** | `dist` |
| **Plan** | Free |

### 3b. Set Frontend Build-Time Environment Variable

| Variable | Value | Notes |
|---|---|---|
| `VITE_API_URL` | `https://crypto-forever-api.onrender.com` | **Build-time** — baked into the bundle by Vite. Set BEFORE triggering a build. |

> [!IMPORTANT]
> `VITE_API_URL` is baked into the JavaScript bundle at **build time** by Vite.
> If you change it after the first build, you must **trigger a manual redeploy**
> of the frontend for the change to take effect.

### 3c. Verify SPA Fallback

After the frontend deploys, test direct URL access:

- `https://<REPLACE_WITH_FRONTEND_HOSTNAME>/events-news` → should load the app (not 404)
- `https://<REPLACE_WITH_FRONTEND_HOSTNAME>/about` → should load the app (not 404)
- `https://<REPLACE_WITH_FRONTEND_HOSTNAME>/admin` → should load the app (not 404)

Both `public/_redirects` and `render.yaml` SPA rewrite rules serve `index.html` for client routes on Render Static Sites.

---

## Step 4 — Update Backend with Frontend URL

After the frontend URL is confirmed (`https://crypto-forever-frontend.onrender.com`):

Go to **Render → crypto-forever-api → Environment** and update or add:

| Variable | Exact Value |
|---|---|
| `CORS_ORIGINS` | `https://crypto-forever-frontend.onrender.com` |
| `SIWE_DOMAIN` | `crypto-forever-frontend.onrender.com` |
| `SIWE_URI` | `https://crypto-forever-frontend.onrender.com` |

Then click **Save Changes** — Render will restart the backend automatically.

---

## Cross-Origin Authentication — Why These Settings Are Required

### The Two-Origin Setup

```
Frontend:  https://crypto-forever-frontend.onrender.com   (Render Static Site)
Backend:   https://crypto-forever-api.onrender.com        (Render Web Service)
```

These are **different origins** because they have different hosts
(`crypto-forever-frontend.onrender.com` ≠ `crypto-forever-api.onrender.com`).
They are also **cross-site**: `onrender.com` is listed in the
[Public Suffix List](https://publicsuffix.org/), so each subdomain is its own
independent eTLD+1 — the browser treats them like unrelated domains, not
like two subdomains of the same site.

> [!NOTE]
> **Cross-origin vs cross-site — the distinction matters:**
> - **Cross-origin** (different scheme/host/port): always true here — different hosts.
>   This triggers CORS checks and requires `credentials: true` on the CORS plugin.
> - **Cross-site** (different eTLD+1 per the Public Suffix List): also true here because
>   `onrender.com` is in the PSL. This is what determines `SameSite` cookie behaviour.
>   Two subdomains of a site NOT in the PSL (e.g. `app.example.com` + `api.example.com`)
>   would be cross-origin but **same-site** — their cookies would work with `SameSite=Lax`.
>   Here, that is not the case.

### Why `SameSite=None` is Required

All authenticated API calls use `credentials: 'include'`:

```ts
fetch(`${API_BASE}/api/auth/session`, { credentials: 'include' })
```

| `COOKIE_SAME_SITE` | Behaviour on cross-site requests |
|---|---|
| `lax` (default) | Browser **withholds** cookie on cross-site sub-resource requests → auth routes return 401 |
| `strict` | Browser **withholds** cookie on all cross-site requests → same result |
| `none` | Browser **includes** cookie on cross-site credentialed requests ← **required for preview** |

`SameSite=None` is safe here because:
- `Secure=true` is auto-enforced when `NODE_ENV=production` — cookies only sent over HTTPS ✅
- `HttpOnly=true` — JavaScript cannot read the cookie ✅
- `signed=true` — HMAC-signed with `COOKIE_SECRET` — cannot be forged ✅
- CORS allowlist (`CORS_ORIGINS`) — only the specific frontend URL is accepted ✅

### Browser Third-Party Cookie Restrictions

> [!WARNING]
> `SameSite=None; Secure` instructs the browser to send the cookie on cross-site
> requests, but **some browsers apply additional third-party cookie restrictions
> that override this setting:**
>
> | Browser | Behaviour |
> |---|---|
> | **Chrome** | Typically works — but Chrome's third-party cookie policy is under active review and may change. Browser privacy settings or extensions can block cross-site cookies. ⚠️ |
> | **Firefox** | Typically works — but Firefox Enhanced Tracking Protection (Strict mode) can block cross-site cookies. Browser settings may override SameSite=None. ⚠️ |
> | **Safari (ITP)** | May block cross-site cookies even with `SameSite=None` when Intelligent Tracking Prevention is active. Login may fail silently. ⚠️ |
> | **Brave (Shields Up)** | Blocks third-party cookies by default — login will likely fail. ⚠️ |
> | **Edge** | Typically works with default settings, but privacy settings or extensions may block cross-site cookies. ⚠️ |
>
> **For the preview, test in Chrome or Firefox with default settings.** If testers use Safari or Brave,
> they may need to lower privacy settings for the `.onrender.com` domain, or
> you can serve both frontend and backend from the same apex domain using a
> Vercel API proxy rewrite (eliminating the cross-site issue entirely).

### SIWE Domain and URI

The SIWE (Sign-In With Ethereum) protocol embeds `domain` and `uri` into the
message the user signs with their wallet. The backend validates them with exact
string equality.

**How the frontend builds the SIWE message** ([`src/hooks/useAuth.ts`](src/hooks/useAuth.ts)):

```ts
// Frontend takes domain/uri from the nonce response:
const domain = nonceData.domain ?? window.location.hostname;
const uri    = nonceData.uri    ?? window.location.origin;
```

The backend nonce endpoint returns `SIWE_DOMAIN` and `SIWE_URI` from its environment config.
The frontend uses those values to build the SIWE message, then posts the signed message back.
The backend verifies exact equality:

| Config value | Must equal |
|---|---|
| `SIWE_DOMAIN` | The **frontend hostname** the user is visiting |
| `SIWE_URI` | The **frontend origin URL** the user is visiting |

If these do not match the actual browser URL, every wallet sign-in will fail with a
`400 SIWE domain mismatch` or `400 SIWE URI mismatch` error.

> [!IMPORTANT]
> **SIWE_DOMAIN and SIWE_URI are validated by exact string equality.**
> The backend compares the values in the signed message against the configured environment
> variables using strict equality — no normalisation is applied.
> - Use the exact hostname and URL that Render assigns (copy-paste from the Render dashboard).
> - Do not add `https://` to `SIWE_DOMAIN` — it must be a bare hostname only.
> - Do not add a trailing slash to `SIWE_URI` — `https://example.onrender.com` and
>   `https://example.onrender.com/` are treated as different values and login will fail.

**For the two-origin Render preview:**

```
SIWE_DOMAIN = crypto-forever-frontend.onrender.com        ← frontend hostname, no https://
SIWE_URI    = https://crypto-forever-frontend.onrender.com ← frontend full origin URL
```

### Environment Variable Summary

| Variable | Location | Timing | Value |
|---|---|---|---|
| `VITE_API_URL` | Frontend build env | **Build-time** | `https://crypto-forever-api.onrender.com` |
| `CORS_ORIGINS` | Backend runtime env | Runtime | `https://crypto-forever-frontend.onrender.com` |
| `SIWE_DOMAIN` | Backend runtime env | Runtime | `crypto-forever-frontend.onrender.com` |
| `SIWE_URI` | Backend runtime env | Runtime | `https://crypto-forever-frontend.onrender.com` |
| `COOKIE_SAME_SITE` | Backend runtime env | Runtime | `none` |
| `COOKIE_SECURE` | Auto-set | Runtime | `true` (auto, via `NODE_ENV=production`) |

---

## Database Behaviour on Free Tier

> [!CAUTION]
> **SQLite on Render free tier is ephemeral. All data is lost on every restart.**

| Event | Database outcome |
|---|---|
| New deploy | Database recreated from scratch |
| Service restart (manual or crash) | Database recreated from scratch |
| Service wake from sleep | Database recreated from scratch |
| Service update (new commit) | Database recreated from scratch |

**What happens on startup** (from `backend/src/db/schema.ts`):
- Tables are created if they do not exist (`sessions`, `nonces`, `posts`, `watchlists`, `site_settings`, `telegram_updates`, `telegram_sync_logs`)
- Initial sample posts and site settings are seeded only if empty (`seedPostsIfEmpty`, `seedSiteSettingsIfEmpty`)

**User data that is lost on Render Free restarts/sleep:**
- All user sessions (users must re-login after every restart)
- All personal watchlists
- Any admin-created posts, site settings changes, or Telegram-synced posts/tombstones/logs

**Never deploy this ephemeral configuration for real production users.**

For persistent storage, attach a Render Persistent Disk (`/data` mount path on a paid `starter` or higher plan) and set:
```
SQLITE_DB_PATH=/data/crypto_forever.db
```
(Or migrate to a managed PostgreSQL database before production launch.)

---

## Post-Deployment Verification Checklist

After both services are live and all environment variables are set (note: [render.yaml](render.yaml) ships with `REPLACE_WITH_*` placeholders until configured in the Render dashboard):

### Backend checks

- [ ] `GET https://<REPLACE_WITH_BACKEND_HOSTNAME>/api/health` → `{"status":"ok","ts":"..."}`
- [ ] `GET https://<REPLACE_WITH_BACKEND_HOSTNAME>/api/settings` → returns default/configured site settings
- [ ] Logs show `[server] Crypto Forever backend listening on http://0.0.0.0:PORT`
- [ ] No `FATAL` lines in Render logs

### Frontend checks

- [ ] `https://<REPLACE_WITH_FRONTEND_HOSTNAME>` loads the app (not a blank page)
- [ ] `https://<REPLACE_WITH_FRONTEND_HOSTNAME>/events-news` loads (not 404)
- [ ] `https://<REPLACE_WITH_FRONTEND_HOSTNAME>/about` loads (not 404)
- [ ] `https://<REPLACE_WITH_FRONTEND_HOSTNAME>/admin` loads (not 404)
- [ ] Browser DevTools → Network → any `/api/` request shows `Access-Control-Allow-Origin` matching your exact frontend origin

### Auth checks

- [ ] Connect wallet → SIWE message pops up with the correct domain shown
- [ ] Sign message → session cookie set in DevTools → Application → Cookies
- [ ] Cookie shows: `HttpOnly`, `Secure`, `SameSite=None`
- [ ] Reload page → still logged in (session persisted)

> [!NOTE]
> **Safari ITP / Brave Shields** may block `SameSite=None` cookies in strict mode.
> This is a known limitation of cross-origin preview deployments. Test in Chrome or
> Firefox first. For production, consider a same-domain proxy setup instead.

---

## Common Deployment Errors and Fixes

| Symptom | Likely cause | Fix |
|---|---|---|
| Backend crashes on startup | `COOKIE_SECRET` missing or < 64 chars | Set correct secret in Render dashboard |
| `GET /api/health` → 503 for 60 s | Service is waking from sleep | Wait and retry |
| Login fails: `SIWE domain mismatch` | `SIWE_DOMAIN` does not match the frontend URL | Update `SIWE_DOMAIN` in backend env, restart |
| Login fails: `SIWE URI mismatch` | `SIWE_URI` does not match | Update `SIWE_URI`, restart |
| API calls return `401` after login | `SameSite` cookie not sent | Verify `COOKIE_SAME_SITE=none`, check HTTPS |
| API calls return `CORS error` | `CORS_ORIGINS` wrong | Update to exact frontend URL, restart backend |
| `/events-news`, `/about`, or `/admin` → 404 | SPA fallback not working | Check `public/_redirects` and `render.yaml` rewrite rules |
| Login works but session lost on reload | `COOKIE_SECRET` changed between restarts | On free tier ephemeral secret is regenerated — set a fixed `COOKIE_SECRET` |
| `node:sqlite` not found | Node.js < 22 | Verify `backend/.node-version` = `22`, re-deploy |
| Frontend shows `localhost:3001` API errors | `VITE_API_URL` not set before build | Set env var, trigger manual redeploy |

---

## URL Configuration Sequence (Step by Step)

```
1. Deploy backend  → note URL: https://crypto-forever-api.onrender.com
                                            ↓
2. Set VITE_API_URL = https://crypto-forever-api.onrender.com  (frontend build env)
                                            ↓
3. Deploy frontend → note URL: https://crypto-forever-frontend.onrender.com
                                            ↓
4. Set in backend env:
   CORS_ORIGINS = https://crypto-forever-frontend.onrender.com
   SIWE_DOMAIN  = crypto-forever-frontend.onrender.com
   SIWE_URI     = https://crypto-forever-frontend.onrender.com
                                            ↓
5. Restart backend (Render does this automatically on env var save)
                                            ↓
6. Verify /api/health, CORS, login flow
```

---

## Security Summary for Preview Deployment

| Property | Value | Enforced by |
|---|---|---|
| Cookie `HttpOnly` | ✅ true | `auth.ts` |
| Cookie `Secure` | ✅ true | `env.ts` (auto in production) |
| Cookie `SameSite` | `none` (required for preview) | `COOKIE_SAME_SITE` env var |
| Cookie HMAC-signed | ✅ true | `@fastify/cookie` with `COOKIE_SECRET` |
| `COOKIE_SECRET` minimum | ≥ 64 chars | `env.ts` — startup error if violated |
| CORS allowlist | Exact origin match | `index.ts` — no wildcard |
| `credentials: true` | ✅ | Paired with specific origin |
| SIWE domain check | Exact string equality | `auth.ts` |
| SIWE URI check | Exact string equality | `auth.ts` |
| Admin access | Server-side session only | `requireAdmin.ts` |
| Agent ID fail-closed | RPC error → `unavailable` / no access | `auth.ts` |

---

## Future Production Path

When ready to move beyond free preview:

1. **Upgrade** backend to Render Starter plan (\$7/month) — eliminates sleep
2. **Add** Render Persistent Disk — mount at `/data`, set `SQLITE_DB_PATH=/data/crypto_forever.db`
3. **Consider** migrating to PostgreSQL for multi-instance scaling
4. **Add** Litestream replication for SQLite WAL backup
5. **Use** a custom domain — set `SIWE_DOMAIN`/`SIWE_URI` to the custom domain
6. **Change** `COOKIE_SAME_SITE` back to `lax` if frontend/backend share the same apex domain
7. **Run** `npm audit` across all packages before launch
8. **Configure** per-route stricter rate limiting on `/api/auth/verify`
9. **Review** `backend/SQLITE_BACKUP_GUIDE.md` for backup strategy

---

## Verification Before Deploying

Run all current local verification commands (`npx tsc -b --noEmit`, `npm run lint`, `npm run build`, `node --test tests/chainSwitch.test.ts tests/urlSafety.test.ts`, and `cd backend && npx tsc --noEmit && npm test`) before pushing and deploying. Live end-to-end checks on deployed Render/Vercel hosts still must be executed manually after provisioning real secrets.

---

*Guide covers preview setup only. No services have been deployed,
no accounts created, and no real secrets are committed in source control. All secret values must
be generated and entered manually by the project owner in the hosting dashboard.*
