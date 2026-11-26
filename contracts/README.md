# Crypto Forever Smart Contracts

Minimal, non-custodial, zero-token BNB Smart Chain contracts for **Crypto Forever** Agent ID integration.

## Contracts

- `contracts/interfaces/IHandleRegistry.sol` — Interface for the official SPACE ID Agent ID registry (`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` on BNB Smart Chain Mainnet).
- `contracts/CryptoForeverAgentHub.sol` — Agent ID-gated watchlist preferences, admin editorial briefing hash anchoring, and 1-per-soulbound-Agent-ID briefing endorsements.
- `contracts/mocks/MockHandleRegistry.sol` — Test-only mock for local Hardhat & optional BSC Testnet testing.

See [`OWNER_PERMISSIONS.md`](./OWNER_PERMISSIONS.md) for the full disclosure of privileged functions.

## Commands

```bash
npm install
npm run compile
npm test
```

### BNB Smart Chain Testnet Deployment & Verification

1. Copy `.env.example` to `.env` and fill in `DEPLOYER_PRIVATE_KEY` (testnet wallet) and `BSCSCAN_API_KEY`.
2. Deploy to BSC Testnet (`chainId: 97`):
   ```bash
   npm run deploy:testnet
   ```
3. Verify on BscScan Testnet:
   ```bash
   npx hardhat verify --network bscTestnet <HUB_ADDRESS> <REGISTRY_ADDRESS> <OWNER_ADDRESS>
   ```
