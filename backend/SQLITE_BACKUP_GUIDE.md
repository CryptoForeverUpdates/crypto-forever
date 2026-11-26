# SQLite Backup & Restore Guide

**Database:** `backend/data/crypto_forever.db`  
**Engine:** Node.js built-in `node:sqlite` (Node 22+), WAL mode enabled

> [!IMPORTANT]
> The database holds active user sessions, posts, research briefings, and per-user watchlists.
> Sessions are recoverable via re-login; content is recoverable from admin re-entry if lost.
> Watchlists are **not** recoverable without a backup — back up regularly in production.

---

## 1. What to Back Up

| Path | Contents | Frequency |
|---|---|---|
| `data/crypto_forever.db` | All application data | Daily minimum |
| `data/crypto_forever.db-wal` | Uncommitted WAL frames (always back up with main file) | With every main backup |
| `data/crypto_forever.db-shm` | Shared memory index (optional — regenerated automatically) | Optional |

> [!CAUTION]
> Always back up `crypto_forever.db` and `crypto_forever.db-wal` together.
> Backing up only the main file while WAL is active may produce a corrupt backup.

---

## 2. Hot Backup (while server is running) — Recommended

Use SQLite's built-in `.backup` command, which is safe to run while the server writes:

```bash
# From the backend/ directory
sqlite3 data/crypto_forever.db ".backup /path/to/backups/crypto_forever_$(date +%Y%m%d_%H%M%S).db"
```

This uses the SQLite Online Backup API — transactionally consistent, no downtime required.

**Install sqlite3 CLI on common platforms:**

```bash
# Ubuntu / Debian
sudo apt install sqlite3

# macOS (Homebrew)
brew install sqlite3

# Windows (chocolatey)
choco install sqlite
# or download from https://sqlite.org/download.html
```

---

## 3. Cold Backup (server stopped)

If the server is not running, a simple file copy is safe:

```bash
# Stop the backend first, then:
cp data/crypto_forever.db        /path/to/backups/crypto_forever_$(date +%Y%m%d).db
cp data/crypto_forever.db-wal    /path/to/backups/crypto_forever_$(date +%Y%m%d).db-wal
```

---

## 4. Automated Daily Backup (Linux/macOS cron)

Add to crontab (`crontab -e`) for daily 2 AM backup, keeping 30 days:

```cron
0 2 * * * sqlite3 /home/user/crypto-forever/backend/data/crypto_forever.db \
  ".backup /home/user/backups/crypto_forever_$(date +\%Y\%m\%d).db" && \
  find /home/user/backups -name "crypto_forever_*.db" -mtime +30 -delete
```

---

## 5. Continuous Replication with Litestream (Recommended for Production)

[Litestream](https://litestream.io) streams WAL changes to S3, GCS, Azure Blob, or SFTP
in real time with sub-second RPO, no application changes required.

**Install:**
```bash
# Linux
wget https://github.com/benbjohnson/litestream/releases/latest/download/litestream-linux-amd64.tar.gz
tar xf litestream-linux-amd64.tar.gz && sudo mv litestream /usr/local/bin/
```

**Example `litestream.yml`:**
```yaml
dbs:
  - path: /home/user/crypto-forever/backend/data/crypto_forever.db
    replicas:
      - type: s3
        bucket: your-backup-bucket
        path: crypto-forever/crypto_forever.db
        region: us-east-1
        # Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in environment
```

**Run as a systemd service:**
```bash
litestream replicate -config /etc/litestream.yml
```

---

## 6. Restore Procedure

### From a hot/cold backup file

```bash
# 1. Stop the backend server
# 2. Replace the database file
cp /path/to/backups/crypto_forever_20261127.db data/crypto_forever.db
# 3. Remove any stale WAL and SHM files
rm -f data/crypto_forever.db-wal data/crypto_forever.db-shm
# 4. Start the backend server
```

### From Litestream replica

```bash
# 1. Stop the backend server
# 2. Restore from the replica
litestream restore -config /etc/litestream.yml /path/to/crypto_forever.db
# 3. Move to data directory
mv /path/to/crypto_forever.db data/crypto_forever.db
# 4. Start the backend server
```

---

## 7. Verify a Backup

```bash
sqlite3 /path/to/backups/crypto_forever_20261127.db "PRAGMA integrity_check;"
# Expected output: ok
```

```bash
sqlite3 /path/to/backups/crypto_forever_20261127.db \
  "SELECT COUNT(*) AS sessions FROM sessions; SELECT COUNT(*) AS posts FROM posts; SELECT COUNT(*) AS watchlist FROM watchlists;"
```

---

## 8. Security Notes

- Store backups outside the application directory (different disk or remote storage)
- Encrypt backups at rest if they contain user watchlist data (personal wallet addresses)
- Restrict backup file permissions: `chmod 600 /path/to/backups/*.db`
- Never commit `data/` or any `.db` file to Git — `backend/data/` is in `.gitignore`
- Rotate backup encryption keys periodically if using encrypted remote storage

---

## 9. What the Application Already Does

The application (`backend/src/db/schema.ts`) sets:
- `PRAGMA journal_mode = WAL` — write-ahead logging for concurrent reads and durability
- `PRAGMA foreign_keys = ON` — referential integrity enforced

Sessions are purged automatically every 30 minutes via `setInterval(purgeExpiredSessions, ...)`.
Nonces older than 5 minutes are purged per-request during the nonce generation flow.

There is **no built-in automated backup** in the application itself — this is an operational responsibility handled at the deployment level using the methods above.
