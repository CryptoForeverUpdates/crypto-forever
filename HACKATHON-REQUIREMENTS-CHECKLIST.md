# Binance Wallet × BNB Chain Agent ID Hackathon — Official Eligibility Checklist

**Source of Truth:** [Binance Official Announcement (`95f5dbe0ea674a48a739b59e046648bf`)](https://www.binance.com/en/support/announcement/detail/95f5dbe0ea674a48a739b59e046648bf)
**Audit Date:** 2026-11-26
**Project:** Crypto Forever (`crypto-forever`)

> **Important:** SIWE (Sign-In with Ethereum) login is an **off-chain** message signature. It does **NOT** count as an on-chain smart contract interaction. No fake users, artificial transactions, or Mainnet deployments have been performed.

---

## 1. Hackathon Timeline

| Milestone | Official Schedule (UTC) | Current Status |
|-----------|-------------------------|----------------|
| Submission Period | `2026-11-18 08:00` – `2026-12-09 08:00` | Active window (as of 2026-11-26) |
| Internal Review Period | `2026-12-09 08:00` – `2026-12-17 08:00` | Upcoming |
| Public Review Period | `2026-12-17 08:00` – `2026-12-20 08:00` | Upcoming |

---

## 2. Requirement-by-Requirement Checklist

| # | Official Requirement | Current Crypto Forever Status | Evidence Available | Remaining Work | Owner / External Action Needed? |
|---|----------------------|-------------------------------|--------------------|----------------|---------------------------------|
| 1 | **Build & deploy a live dApp on BNB Chain** | **INCOMPLETE (Local Only)** | Frontend (`http://localhost:5173`) and backend (`http://127.0.0.1:3001`) run locally. | Deploy frontend and backend to public HTTPS hosting. | **Yes** — owner hosting & DNS setup. |
| 2 | **BNB Chain smart contract deployment** | **INCOMPLETE** | `contracts/` exists in repo, but no contract has been deployed to BSC Mainnet (per scope constraint). | Decide whether to deploy a participating contract on BNB Chain Mainnet and wire it to genuine user interactions. | **Yes** — explicit owner approval + Mainnet gas/deployment. |
| 3 | **BscScan contract source verification & open-source requirement** | **INCOMPLETE** | No participating contract deployed yet on BscScan; repo open-source license/public visibility not finalized. | Verify deployed contract source code on BscScan and ensure public repository access per submission guidelines. | **Yes** — owner BscScan verification & GitHub visibility. |
| 4 | **Genuine Agent ID integration** | **IMPLEMENTED (Read-Only Identity & Gating)** | Backend `agentIdVerifier.ts` reads `balanceOf` and `handleOf` on official SPACE ID HandleRegistry (`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`, Chain ID 56) during SIWE login; fails closed on RPC error; gates Premium Events & News, full Research Briefings, and displays `MemberBadge`. | Test end-to-end in a real external browser with a genuine Agent ID wallet. | **Yes** — owner manual test with live Agent ID wallet. |
| 5 | **Participating contract addresses submitted** | **INCOMPLETE** | None submitted (no Mainnet contract deployed). | Record deployed & BscScan-verified participating contract address(es) in the submission form. | **Yes** — after contract deployment. |
| 6 | **30 unique Agent ID addresses interacting on-chain** *(Award Eligibility Threshold — e.g. Innovation Award / Ecosystem Pioneer rankings)* | **NOT MET (`0` verified on-chain)** | Crypto Forever currently performs **off-chain** SIWE + read-only RPC checks only; no on-chain contract interactions are triggered. | If targeting award eligibility requiring 30 unique Agent ID addresses interacting with participating smart contracts, deploy a genuine on-chain feature (without artificial/sybil activity) and attract ≥ 30 real Agent ID users. | **Yes** — product/contract decision + genuine community adoption. |
| 7 | **Submission materials & project information** | **PARTIAL** | `README.md`, `SETUP.md`, `USER_TESTING.md`, `PHASE6-REPORT.md`, `FINAL-READINESS-REPORT.md` exist locally. | Prepare final submission description, demo video/screenshots, live URL, public repo link, and contract address(es). | **Yes** — owner hackathon portal submission. |
| 8 | **Security red lines (no private keys, no custody, no sybil/fake volume)** | **COMPLIANT** | Verified across codebase: no private keys/seed phrases collected, no QR pairing, no payments/custody/transfers, HMAC-signed HttpOnly cookies, fail-closed RPC verification, no artificial transactions. *(Note: no independent security audit performed.)* | Maintain red-line compliance during any future deployment. | No (already compliant locally). |

---

## 3. Award Categories Summary (Per Official Announcement)

- **Total Prize Pool:** `60,000 USDC` (split across project tracks and community campaigns; winning projects may also receive rare two-digit/two-letter Agent IDs).
- **Agent ID Ecosystem Pioneer Award:** Ranked by objective on-chain metrics (interacting unique Agent ID holder addresses, transaction counts, and transaction volume).
- **Agent Application Innovation Award:** Evaluated by a judging panel on practical implementation, feasibility, creativity, and real-world application value (requires live product and **at least 30 unique Agent ID addresses** interacting with participating smart contracts during the submission period).
- **Community Award:** Community-driven promotion/engagement campaigns.

---

## 4. Honest Readiness Verdict

Crypto Forever is **demo-ready locally** as a read-only crypto intelligence & Agent ID-gated research platform, **but is NOT yet eligible for hackathon awards** until:
1. The app is deployed to a live public HTTPS URL,
2. A participating smart contract is deployed on BNB Chain and verified/open-sourced on BscScan (if required for the target track), and
3. At least **30 unique genuine Agent ID addresses** interact on-chain with the participating contract(s) during the submission period.
