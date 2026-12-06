# PRODUCTION DEPLOYMENT GUIDE
**Crypto Forever — Full-Stack Production Deployment**
*Last Updated: 2026-12-07*

> [!NOTE]
> Verify repository ownership (`https://github.com/CryptoForeverUpdates/crypto-forever`) and keep `backend/.env` and SQLite database files private and outside version control. Check [docs/HACKATHON_READINESS.md](docs/HACKATHON_READINESS.md) for current readiness gaps before deploying.

---

## Prerequisites

| Requirement | Minimum Version | Purpose |
|-------------|----------------|---------|
| Node.js | 22.x LTS | Native SQLite (`node:sqlite`), ESM support |
| npm | 10.x | Package management |
| Linux/macOS server | Ubuntu 22.04+ recommended | Hosting |
| HTTPS domain | Required | Secure cookies; SIWE domain requirement |
| Reverse proxy | nginx 1.24+ or Caddy 2 | TLS termination, static file serving |

> [!IMPORTANT]
> Node.js **22+** is required. The backend uses `node:sqlite` which is only available in Node 22+. Earlier versions will fail to start.

---

## 1. Server Setup

```bash
# Install Node.js 22 via nvm (recommended)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
nvm install 22
nvm use 22
node --version  # Verify: v22.x.x

# Install PM2 process manager
npm install -g pm2
```

---

## 2. Clone & Install

```bash
git clone https://github.com/CryptoForeverUpdates/crypto-forever.git /srv/crypto-forever
cd /srv/crypto-forever

# Install frontend deps
npm ci

# Install backend deps
cd backend && npm ci && cd ..
```

---

## 3. Environment Configuration

### 3.1 Backend Environment (`backend/.env`)

Copy the example and fill in production values:

```bash
cp backend/.env.example backend/.env
nano backend/.env
```

**Complete production `backend/.env` template:**

```env
# ── Server ───────────────────────────────────────────────────
PORT=3001
HOST=127.0.0.1
NODE_ENV=production

# ── Database ─────────────────────────────────────────────────
# Use an absolute path on persistent storage (do NOT use ephemeral disks)
SQLITE_DB_PATH=/srv/crypto-forever/backend/data/crypto_forever.db

# ── Security ─────────────────────────────────────────────────
# PLACEHOLDER: Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
COOKIE_SECRET=<REPLACE_WITH_64_HEX_CHARACTER_SECRET>
COOKIE_SECURE=true
# Use strict/lax for same-origin/same-site; use none for cross-site frontend/backend origins
COOKIE_SAME_SITE=strict

# ── CORS & SIWE ───────────────────────────────────────────────
CORS_ORIGINS=https://<REPLACE_WITH_YOUR_DOMAIN>
SIWE_DOMAIN=<REPLACE_WITH_YOUR_DOMAIN>
SIWE_URI=https://<REPLACE_WITH_YOUR_DOMAIN>
SIWE_CHAIN_ID=56

# ── BNB Chain RPC ─────────────────────────────────────────────
# publicnode supports eth_getLogs (required for Agent ID activity)
BSC_RPC_URL=https://bsc-rpc.publicnode.com

# ── Agent ID ─────────────────────────────────────────────────
AGENT_ID_REGISTRY_ADDRESS=0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F
# PLACEHOLDER: Deployed project contract address (if deployed to mainnet)
PARTICIPATING_CONTRACT_ADDRESSES=<REPLACE_WITH_DEPLOYED_CONTRACT_ADDRESS>
AGENT_ID_ACTIVITY_LOOKBACK_BLOCKS=5000

# ── Admin ─────────────────────────────────────────────────────
# PLACEHOLDER: Comma-separated lowercase 0x... admin wallet addresses (empty denies all admin access)
ADMIN_ADDRESSES=<REPLACE_WITH_ADMIN_WALLET_ADDRESS>

# ── Telegram Channel CMS (server-side only, optional) ────────
TELEGRAM_BOT_TOKEN=<REPLACE_WITH_BOT_TOKEN>
TELEGRAM_WEBHOOK_SECRET=<REPLACE_WITH_WEBHOOK_SECRET>
TELEGRAM_ALLOWED_CHANNEL_ID=<REPLACE_WITH_CHANNEL_ID>

# ── Session ───────────────────────────────────────────────────
SESSION_TTL_HOURS=24
```

> [!CAUTION]
> Never commit `backend/.env` to version control. Verify `backend/data/` and `backend/.env` are listed in `.gitignore` before the first `git push`.

### 3.2 Frontend Environment

When serving frontend and backend under the same origin behind a reverse proxy, build-time `VITE_API_URL` can match the `/api` origin (or empty if proxied). When hosting the SPA on a separate origin (such as Vercel or a separate static site host), set `VITE_API_URL=https://<REPLACE_WITH_BACKEND_URL>` at Vite build time (`COOKIE_SAME_SITE=none` required on backend).

---

## 4. Build

```bash
cd /srv/crypto-forever

# Build frontend (outputs to dist/)
npm run build

# Build backend TypeScript
npm run build --prefix backend
```

---

## 5. Database Persistence

```bash
# Create data directory (if not present)
mkdir -p /srv/crypto-forever/backend/data

# Set ownership
chown -R www-data:www-data /srv/crypto-forever/backend/data
# Or your deploy user:
chown -R deploy:deploy /srv/crypto-forever/backend/data
```

The SQLite database will be auto-created and migrated on first backend startup.

> [!WARNING]
> **Back up `/srv/crypto-forever/backend/data/crypto_forever.db` regularly.** This file contains all posts, events, site settings, Telegram sync state/logs, sessions, watchlists, and nonces.

---

## 6. Process Manager (PM2)

Create `ecosystem.config.cjs` at `/srv/crypto-forever/`:

```javascript
module.exports = {
  apps: [
    {
      name: 'crypto-forever-backend',
      cwd: '/srv/crypto-forever/backend',
      script: 'dist/index.js',
      env: {
        NODE_ENV: 'production',
      },
      instances: 1,           // SQLite requires single instance
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      error_file: '/var/log/crypto-forever/backend-error.log',
      out_file: '/var/log/crypto-forever/backend-out.log',
    },
  ],
};
```

```bash
mkdir -p /var/log/crypto-forever
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup  # Follow the printed instruction to enable auto-restart on reboot
```

---

## 7. Nginx Reverse Proxy

```nginx
# /etc/nginx/sites-available/crypto-forever
server {
    listen 80;
    server_name YOUR_DOMAIN.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name YOUR_DOMAIN.com;

    ssl_certificate     /etc/letsencrypt/live/YOUR_DOMAIN.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/YOUR_DOMAIN.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers on;

    # Security headers
    add_header X-Content-Type-Options nosniff;
    add_header X-Frame-Options DENY;
    add_header X-XSS-Protection "1; mode=block";
    add_header Referrer-Policy strict-origin-when-cross-origin;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # API reverse proxy → backend
    location /api/ {
        proxy_pass         http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade $http_upgrade;
        proxy_set_header   Connection 'upgrade';
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # Static frontend files
    root /srv/crypto-forever/dist;
    index index.html;

    # SPA fallback — all non-API routes → index.html
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache static assets
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff2?)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

```bash
ln -s /etc/nginx/sites-available/crypto-forever /etc/nginx/sites-enabled/
nginx -t  # Verify config
systemctl reload nginx

# Obtain TLS certificate
certbot --nginx -d YOUR_DOMAIN.com
```

---

## 8. Health Check

```bash
# Backend health
curl https://YOUR_DOMAIN.com/api/health
# Expected: {"status":"ok","ts":"..."}

# Frontend
curl -I https://YOUR_DOMAIN.com/
# Expected: HTTP/2 200
```

---

## 9. Rollback Procedure

```bash
# 1. Stop backend
pm2 stop crypto-forever-backend

# 2. Restore from git
cd /srv/crypto-forever
git stash  # or git checkout <previous-sha>

# 3. Rebuild
npm run build
npm run build --prefix backend

# 4. Restart
pm2 restart crypto-forever-backend

# 5. If DB migration failed — restore backup
cp /backups/crypto_forever.db.bak backend/data/crypto_forever.db
pm2 restart crypto-forever-backend
```

---

## 10. Known RPC Issues

| RPC URL | `eth_getLogs` | Recommended Use |
|---------|---------------|-----------------|
| `https://bsc-dataseed.binance.org` | ❌ fails with `-32005 limit exceeded` | Do NOT use as `BSC_RPC_URL` in production |
| `https://bsc-rpc.publicnode.com` | ✅ Supported | **Use this** |
| `https://bsc-dataseed1.defibit.io` | ⚠️ Untested | Fallback option |

Set `BSC_RPC_URL=https://bsc-rpc.publicnode.com` in production `backend/.env`.

---

## 11. Post-Deploy Checklist

- [ ] `COOKIE_SECRET` is a 64-char hex string (minimum required, not default)
- [ ] `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=strict`
- [ ] `NODE_ENV=production` is set
- [ ] `ADMIN_ADDRESSES` contains the correct wallet address(es)
- [ ] `BSC_RPC_URL` points to `publicnode` (not `bsc-dataseed`)
- [ ] `CORS_ORIGINS` matches your production domain exactly
- [ ] `SIWE_DOMAIN` and `SIWE_URI` match your production domain
- [ ] HTTPS is configured and cert is valid
- [ ] `backend/data/` is NOT in git history
- [ ] `backend/.env` is NOT in git history
- [ ] PM2 configured to auto-start on reboot
- [ ] Database backup scheduled (cron or cloud snapshot)
- [ ] Nginx security headers verified
