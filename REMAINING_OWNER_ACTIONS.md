# REMAINING OWNER ACTIONS
**Crypto Forever — What You Must Do Before Launch & Hackathon Submission**
*Date: 2026-11-26*

> [!IMPORTANT]
> This document lists actions that **require your direct involvement** — real wallet signatures, paid services, production deployments, or legal decisions that cannot be automated.

---

## Priority 1 — CRITICAL (Required for Hackathon)

### ACTION 1: Deploy a Smart Contract on BNB Chain
**Deadline: Before December 9, 2026**

The hackathon requires a custom project contract deployed on BSC mainnet.

**What to deploy:**
Write a Solidity smart contract that creates genuine Agent ID interactions. A minimal starting point:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IHandleRegistry {
    function balanceOf(address owner) external view returns (uint256);
}

contract CryptoForeverAccess {
    IHandleRegistry public constant REGISTRY =
        IHandleRegistry(0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F);

    mapping(address => bool) public registered;
    address[] public members;

    event MemberRegistered(address indexed wallet);

    function register() external {
        require(REGISTRY.balanceOf(msg.sender) > 0, "Agent ID required");
        require(!registered[msg.sender], "Already registered");
        registered[msg.sender] = true;
        members.push(msg.sender);
        emit MemberRegistered(msg.sender);
    }

    function memberCount() external view returns (uint256) {
        return members.length;
    }
}
```

**Steps:**
1. Install Hardhat: `cd contracts && npm install`
2. Write contract in `contracts/contracts/CryptoForeverAccess.sol`
3. Deploy to BSC testnet first: `npx hardhat run scripts/deploy.js --network bscTestnet`
4. Test on testnet — ensure the `register()` function works
5. Deploy to BSC mainnet: `npx hardhat run scripts/deploy.js --network bscMainnet`
6. Copy the deployed contract address
7. Verify source on BscScan: `npx hardhat verify --network bscMainnet 0xYOUR_CONTRACT_ADDRESS`

**Update backend config after deploy:**
```env
# In backend/.env
PARTICIPATING_CONTRACT_ADDRESSES=0xYOUR_DEPLOYED_CONTRACT_ADDRESS
```

**Cost:** Requires BNB for gas (~$1-5 USD equivalent for deployment)

---

### ACTION 2: Verify Contract on BscScan
**Deadline: Before December 9, 2026**

After deploying, the contract source code must be publicly verified on BscScan. This satisfies the hackathon's "open-source" requirement.

```bash
npx hardhat verify --network bscMainnet 0xYOUR_CONTRACT_ADDRESS
```

Alternatively, verify manually at [bscscan.com/verifyContract](https://bscscan.com/verifyContract).

---

### ACTION 3: Push to Public GitHub Repository
**Deadline: Before December 9, 2026**

The hackathon requires the project to be open-source.

```bash
cd c:\Users\UseR\Desktop\crypto-forever

# BEFORE pushing, verify .gitignore is correct:
git status  # backend/.env and backend/data/ should NOT appear as new files
# If they appear, add them to .gitignore first

# Add backend/data/ to .gitignore if not present:
# Edit .gitignore and add:  backend/data/

# Then push:
git init  # if not already a git repo
git add .
git commit -m "Initial commit — Crypto Forever"
git remote add origin https://github.com/YOUR_USERNAME/crypto-forever.git
git push -u origin main
```

> [!CAUTION]
> **NEVER commit `backend/.env` or `backend/data/crypto_forever.db`** — they contain your admin wallet address (`.env`) and all user session data (`.db`). Double-check with `git status` before `git add .`.

---

### ACTION 4: Submit to Binance Hackathon Portal
**Deadline: December 9, 2026 at 08:00 UTC**

Go to the official submission form linked from:
https://www.binance.com/en/support/announcement/detail/95f5dbe0ea674a48a739b59e046648bf

**Required submission fields:**
- **Project Name:** Crypto Forever
- **Official Website/App Link:** Your production URL (complete Action 5 first)
- **Contract Address(es):** Your deployed BSC contract (complete Action 1 first)
- **Agent ID Integration Description:**
  > *"Crypto Forever uses Binance Wallet Agent ID (`name.ai`) as the access control system for premium research briefings. On SIWE login, the backend queries the SPACE ID HandleRegistry contract on BNB Chain to verify Agent ID ownership. Only wallets with a verified `name.ai` handle access exclusive research content. The Agent ID handle is displayed as a verified badge. Users can register their wallet address on the CryptoForeverAccess contract to record their on-chain premium membership."*

---

### ACTION 5: Deploy to Production Hosting
**Deadline: Before December 9, 2026**

You need a live production URL for hackathon submission. Options:

| Option | Cost | Setup Time |
|--------|------|------------|
| VPS (DigitalOcean, Linode, Vultr) | ~$6/mo | 2-4 hours |
| Railway.app | Free tier available | 1-2 hours |
| Render.com | Free tier available | 1-2 hours |
| Self-hosted VPS | Hosting cost | 2-4 hours |

Follow `PRODUCTION_DEPLOYMENT_GUIDE.md` for complete deployment instructions.

**After deploying:**
1. Update `backend/.env` with production values (`CORS_ORIGINS`, `SIWE_DOMAIN`, `SIWE_URI`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=strict`)
2. Set a strong `COOKIE_SECRET` (64 hex chars)
3. Configure nginx + HTTPS (Let's Encrypt)
4. Verify `GET https://YOUR_DOMAIN.com/api/health` returns `{"status":"ok"}`

---

## Priority 2 — HIGH (Required Before Launch)

### ACTION 6: Drive Agent ID User Interactions
**Deadline: December 9, 2026**

The hackathon evaluates on-chain engagement metrics — real Agent ID holders interacting with your contract.

**Community outreach plan:**
1. **Telegram:** Post in [https://t.me/CryptoForeverUpdates](https://t.me/CryptoForeverUpdates) with instructions
2. **X (Twitter):** Post at [https://x.com/CryptoForeverUp](https://x.com/CryptoForeverUp) with a demo/screenshots
3. **BNB Chain Discord / Telegram:** Share in BNB Chain community channels
4. **Binance Wallet community:** Share in Agent ID user communities

**Call to action for users:**
> *"If you have a Binance Agent ID, go to [your-site.com], connect your wallet, and register on-chain to access premium crypto research!"*

---

### ACTION 7: Configure Production Environment Secrets

In your production server's `backend/.env`:

```bash
# Generate a strong cookie secret:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Copy the output and paste as COOKIE_SECRET
```

Ensure all production variables are set (see `PRODUCTION_DEPLOYMENT_GUIDE.md` Section 3.1).

---

### ACTION 8: Test Admin Dashboard with Admin Wallet

Using MetaMask with wallet `0x0d4f3635556B77583EFd1ad7a2462574E9879cd6`:

- [ ] Connect wallet and complete SIWE login
- [ ] Verify "Admin" button appears in navbar
- [ ] Create a test post — confirm it appears on the public site
- [ ] Edit the post — confirm changes save
- [ ] Publish/unpublish — confirm status changes
- [ ] Delete the test post — confirm removal
- [ ] Test Events & News CRUD
- [ ] Test Research Briefings CRUD with Agent ID gate toggle

See `USER_TESTING.md` for detailed test steps.

---

## Priority 3 — MEDIUM (Before Launch)

### ACTION 9: Fix `.gitignore` — Add `backend/data/`

The SQLite database directory is not explicitly excluded. Before any `git push`:

```
# In c:\Users\UseR\Desktop\crypto-forever\.gitignore
# Add this line:
backend/data/
```

---

### ACTION 10: Set `BSC_RPC_URL` for Production

The default `bsc-dataseed.binance.org` fails `eth_getLogs` with `-32005` errors. Use publicnode:

```env
# In backend/.env (dev and production)
BSC_RPC_URL=https://bsc-rpc.publicnode.com
```

---

### ACTION 11: Run `npm audit` Before Launch

With internet access:

```bash
cd c:\Users\UseR\Desktop\crypto-forever
npm audit --audit-level=high

cd backend
npm audit --audit-level=high
```

Fix any high or critical severity findings before serving real users.

---

## Priority 4 — LOW (Recommended)

### ACTION 12: Write a README.md

Create `README.md` at the project root with:
- Project description and screenshots
- Tech stack (React 19, Vite, Fastify, SQLite, wagmi, SIWE)
- Local development setup
- Environment variable reference
- Hackathon context

---

### ACTION 13: Consider an Independent Security Audit

Before accepting real users, engage a professional auditor for:
- Smart contract audit
- Backend penetration test
- Dependency vulnerability scan

---

## Owner Action Summary

| # | Action | Priority | Deadline | Effort |
|---|--------|----------|----------|--------|
| 1 | Deploy smart contract on BSC mainnet | 🔴 Critical | Dec 9 | 3-6 hours |
| 2 | Verify contract on BscScan | 🔴 Critical | Dec 9 | 30 min |
| 3 | Push to public GitHub repo | 🔴 Critical | Dec 9 | 30 min |
| 4 | Submit to Binance hackathon portal | 🔴 Critical | Dec 9 | 30 min |
| 5 | Deploy to production hosting | 🔴 Critical | Dec 9 | 2-4 hours |
| 6 | Drive real Agent ID user interactions | 🟠 High | Dec 9 | Ongoing |
| 7 | Configure production secrets (COOKIE_SECRET) | 🟠 High | Before launch | 15 min |
| 8 | Manual admin browser QA | 🟠 High | Before launch | 1 hour |
| 9 | Add `backend/data/` to `.gitignore` | 🟡 Medium | Before push | 2 min |
| 10 | Set `BSC_RPC_URL=publicnode` | 🟡 Medium | Before launch | 2 min |
| 11 | Run `npm audit` | 🟡 Medium | Before launch | 30 min |
| 12 | Write README.md | 🟢 Low | Before launch | 1 hour |
| 13 | Professional security audit | 🟢 Low | Before large-scale launch | External |

---

**Contact for questions:**
- Email: cryptoforeverupdates@gmail.com
- Telegram: https://t.me/CryptoForeverUpdates
- X: https://x.com/CryptoForeverUp
