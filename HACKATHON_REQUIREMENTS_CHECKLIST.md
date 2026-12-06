# HACKATHON REQUIREMENTS CHECKLIST
**Binance Wallet × BNB Chain Agent ID Hackathon 2026**
*Crypto Forever Project — Submission Readiness*
*Last Updated: 2026-12-07*

> [!NOTE]
> **Canonical Root Checklist:** This file (`HACKATHON_REQUIREMENTS_CHECKLIST.md`) and [docs/HACKATHON_READINESS.md](docs/HACKATHON_READINESS.md) are the canonical hackathon readiness documents (the older `2026-11-26` duplicate `HACKATHON-REQUIREMENTS-CHECKLIST.md` has been removed).
>
> **Important:** SIWE (Sign-In with Ethereum) login is an **off-chain** message signature. It does **NOT** count as an on-chain smart contract interaction.

---

## Official Hackathon Details

| Item | Value |
|------|-------|
| Hackathon | Binance Wallet × BNB Chain Agent ID Hackathon 2026 |
| Announcement | https://www.binance.com/en/support/announcement/detail/95f5dbe0ea674a48a739b59e046648bf |
| Submission Period | November 18, 2026 08:00 UTC – **December 9, 2026 08:00 UTC** |
| Internal Review | December 9 08:00 – December 17 08:00, 2026 UTC |
| Public Review | December 17 08:00 – December 20 08:00, 2026 UTC |
| Total Prize Pool | 60,000 USDC |
| Prize Tracks | Ecosystem Pioneer (29K USDC — ranked on-chain metrics), Innovation (29K USDC — live product + ≥ 30 unique Agent ID contracts interactions), Community (2K USDC) |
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
1. Review the local non-payable draft contract at `contracts/contracts/CryptoForeverAgentHub.sol`
2. Deploy it on BSC mainnet (`Chain ID 56`)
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
**Status: ⚠️ PARTIAL — READ-ONLY INTEGRATION ONLY (NOT DEPLOYED ON-CHAIN)**

> *Projects must actively integrate and use Agent ID (`name.ai`) for functional real-world use cases.*

| Item | Status | Notes |
|------|--------|-------|
| Agent ID verification on login | ✅ PASS | SIWE login checks `balanceOf` + `handleOf` on BSC |
| Agent ID handle displayed | ✅ PASS | MemberBadge shows verified handle on profile/navbar |
| Fail-closed on RPC error | ✅ PASS | RPC failure → `unavailable` state, zero fake verification |
| `HandleRegistry` contract address | ✅ PASS | `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` on BSC 56 |
| On-chain contract interaction | ❌ NOT DONE | Local draft `CryptoForeverAgentHub.sol` is not deployed on BSC |

**Integration description:**
> "Crypto Forever verifies SPACE ID Agent ID ownership read-only via `balanceOf(address)` and `handleOf(address)` on BNB Chain (`0x60b9262456de011f7d15a54cdd8c48baaa8b022f`) after gasless SIWE authentication, without paid memberships or token transfers. Read-only verification alone does not replace on-chain contract deployment."

---

### R4 — On-Chain Traction
**Status: ⚠️ DEPENDS ON REAL USERS**

> *Actively guide Agent ID holders to interact with your project contracts during the submission window.*

| Item | Status | Notes |
|------|--------|-------|
| Project contract deployed for interaction | ❌ NOT DONE | Dependent on R1 |
| Real Agent ID users interacting | ❌ NOT FABRICATED | Honest disclosure: cannot fabricate |
| ≥ 30 unique Agent ID addresses interacting on-chain | ❌ NOT MET (`0` verified) | Innovation Award threshold requires ≥ 30 genuine Agent ID addresses interacting with participating project contracts |
| On-chain activity during submission period | ❌ NOT STARTED | Activity must occur Nov 18 – Dec 9, 2026 08:00 UTC |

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

## Smart Contract Reference

A non-payable, zero-token draft contract exists locally at `contracts/contracts/CryptoForeverAgentHub.sol` supporting on-chain Agent ID profile preferences, Events & News briefing anchoring, and Sybil-resistant endorsements. Deploy, verify on BscScan, and test with real community users on BNB Chain Mainnet before submission.
