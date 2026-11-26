# HACKATHON REQUIREMENTS CHECKLIST
**Binance Wallet × BNB Chain Agent ID Hackathon 2026**
*Crypto Forever Project — Submission Readiness*
*Date: 2026-11-26*

---

## Official Hackathon Details

| Item | Value |
|------|-------|
| Hackathon | Binance Wallet × BNB Chain Agent ID Hackathon 2026 |
| Announcement | https://www.binance.com/en/support/announcement/detail/95f5dbe0ea674a48a739b59e046648bf |
| Submission Period | November 18, 2026 08:00 UTC – **December 9, 2026 08:00 UTC** |
| Internal Review | December 9 – December 17, 2026 |
| Public Review | December 17 – December 20, 2026 |
| Total Prize Pool | 60,000 USDC |
| Prize Tracks | Ecosystem Pioneer (29K USDC), Innovation (29K USDC), Community (2K USDC) |
| Pre-registration | Not required |

> [!IMPORTANT]
> **Deadline: December 9, 2026 at 08:00 UTC.** You must submit via the official Binance portal before this date. No extensions are granted.

---

## Requirement Checklist

### R1 — Chain Deployment
**Status: ❌ FAIL — OWNER ACTION REQUIRED**

> *Projects must deploy their smart contracts on BNB Chain (BNB Smart Chain).*

| Item | Status | Notes |
|------|--------|-------|
| Project contract deployed on BSC mainnet | ❌ NOT DONE | No custom project contract has been deployed |
| Contract verified on BscScan | ❌ NOT DONE | Requires deployment first |
| Contract source open-sourced | ❌ NOT DONE | Requires BscScan verification |

**Current state:** Crypto Forever uses SPACE ID's `HandleRegistry` at `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` for read-only Agent ID lookups. This is a third-party contract — Crypto Forever has not deployed its own smart contract.

**Required action:**
1. Write a smart contract that enables a meaningful on-chain interaction with Agent ID (see R3 below for ideas)
2. Deploy it on BSC mainnet
3. Verify source code on BscScan
4. Set `PARTICIPATING_CONTRACT_ADDRESSES=0xYOUR_CONTRACT` in `backend/.env`

---

### R2 — Code Verification & Open Source
**Status: ⚠️ PARTIAL — OWNER ACTION REQUIRED**

| Item | Status | Notes |
|------|--------|-------|
| Project contract verified on BscScan | ❌ NOT DONE | Dependent on R1 (contract deployment) |
| Project code open-sourced | ⚠️ UNKNOWN | GitHub repo status unknown; must be public for judges |

**Required action:**
1. Push the Crypto Forever repository to a **public** GitHub repository
2. Ensure `backend/.env` and `backend/data/` are NOT committed (see `.gitignore`)
3. After contract deploy, verify contract on BscScan with matching source code

---

### R3 — Agent ID Integration
**Status: ✅ PASS (read-only integration)**

> *Projects must actively integrate and use Agent ID (`name.ai`) for functional real-world use cases.*

| Item | Status | Notes |
|------|--------|-------|
| Agent ID verification on login | ✅ PASS | SIWE login checks `balanceOf` + `handleOf` on BSC |
| Agent ID handle displayed | ✅ PASS | MemberBadge shows `handle.ai` in navbar |
| Agent ID gated research briefings | ✅ PASS | Research content locked unless Agent ID verified |
| Fail-closed on RPC error | ✅ PASS | No Agent ID → no premium access |
| `HandleRegistry` contract address | ✅ PASS | `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` on BSC 56 |

**Integration description for submission:**
> "Crypto Forever uses Binance Wallet Agent ID (`name.ai`) as the access control layer for premium research briefings. When a user signs in with SIWE, the backend queries the SPACE ID HandleRegistry contract on BNB Chain to check if the wallet holds an Agent ID. Only wallets with a verified `name.ai` handle can access exclusive research content. The Agent ID handle is displayed as a verified badge in the navigation bar."

**Recommendation:** Consider adding an on-chain interaction (e.g., a subscription contract that records premium access on-chain) to strengthen the "functional use case" claim.

---

### R4 — On-Chain Traction
**Status: ⚠️ DEPENDS ON REAL USERS**

> *Actively guide Agent ID holders to interact with your project contracts during the submission window.*

| Item | Status | Notes |
|------|--------|-------|
| Project contract deployed for interaction | ❌ NOT DONE | Dependent on R1 |
| Real Agent ID users interacting | ❌ NOT FABRICATED | Honest disclosure: cannot fabricate |
| On-chain activity during submission period | ❌ NOT STARTED | Activity must occur Nov 18 – Dec 9, 2026 |

> [!CAUTION]
> **Do NOT fabricate on-chain interactions, fake wallet addresses, or simulate user activity.** This violates hackathon rules and constitutes fraud. All on-chain traction must come from real users interacting with your deployed contract.

**Required action:**
1. Deploy the project contract (R1)
2. Share the project with Agent ID holders via Telegram, X, and community channels
3. Drive genuine users to interact with the contract before December 9, 2026
4. Use the Admin Dashboard → Agent ID Activity tab to monitor interactions

---

### R5 — Submission Materials
**Status: ⚠️ PARTIALLY READY — OWNER ACTION REQUIRED**

Required submission fields:

| Field | Status | Value / Action |
|-------|--------|----------------|
| Project Name | ✅ Ready | Crypto Forever |
| Official Website/App Link | ⚠️ PENDING | Deploy to production domain first |
| Contract Address(es) on BNB Chain | ❌ PENDING | Deploy contract first (R1) |
| Agent ID integration description | ✅ Ready | See R3 above |

**Required action:** Complete R1 and production deployment, then submit through the official Binance hackathon portal.

---

### R6 — Safety & Compliance (Prohibited Actions)
**Status: ✅ PASS**

| Prohibited Action | Status | Notes |
|------------------|--------|-------|
| Login via web barcode scanning | ✅ Not present | SIWE only |
| Storing user sessions on behalf of users | ✅ Not present | Sessions expire in 24h, not stored externally |
| Bypassing user confirmation for transactions | ✅ Not present | No transaction initiation |
| Impersonating Binance brand | ✅ Not present | Distinct "Crypto Forever" brand |
| Insecure private key handling | ✅ Not present | No private keys ever collected |

---

## Summary

| Requirement | Status | Priority |
|-------------|--------|----------|
| R1 — Smart contract deployed on BSC | ❌ FAIL | **CRITICAL** |
| R2 — Contract verified + open-source repo | ⚠️ PARTIAL | **CRITICAL** |
| R3 — Agent ID integration | ✅ PASS | Done |
| R4 — Real on-chain traction | ⚠️ PENDING | **HIGH** |
| R5 — Submit via Binance portal | ⚠️ PENDING | **HIGH** |
| R6 — Safety compliance | ✅ PASS | Done |

---

## Critical Path to Hackathon Submission

```
Day 1-2:  Write project smart contract (access control / subscription)
Day 3:    Deploy contract on BSC testnet → verify → test
Day 4:    Deploy contract on BSC mainnet → verify on BscScan
Day 5:    Update PARTICIPATING_CONTRACT_ADDRESSES in backend/.env
          Push to public GitHub repo
          Deploy site to production hosting
Day 6-19: Drive real Agent ID users to interact (community outreach)
Day 19:   Submit to Binance hackathon portal (before Dec 9, 08:00 UTC)
```

---

## Smart Contract Ideas for Agent ID Integration

If you don't yet have a project contract concept, here are suitable patterns:

1. **AgentIDPremiumAccess.sol** — Users call `grantAccess(agentHandle)` to register their Agent ID on-chain, creating verifiable on-chain proof of premium access
2. **WatchlistRegistry.sol** — Users save their coin watchlists on-chain, keyed by their Agent ID handle
3. **ResearchBriefingNFT.sol** — Mint an NFT badge to Agent ID holders when they read a research briefing
4. **CryptoForeverMembership.sol** — ERC-721 membership card; minted only to verified Agent ID wallets

Any of these would create genuine on-chain interactions tied to Agent IDs while fitting the Crypto Forever use case.
