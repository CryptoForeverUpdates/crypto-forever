# Owner Permissions Disclosure — CryptoForeverAgentHub

In accordance with the Binance Wallet × BNB Chain Agent ID Hackathon open-source and transparency rules, all privileged (`onlyOwner`) functions in `CryptoForeverAgentHub.sol` are explicitly documented below.

## Ownership Model
- Inherits OpenZeppelin `Ownable2Step` so ownership transfers require explicit acceptance by the new owner (`transferOwnership` + `acceptOwnership`).

## Privileged Functions (`onlyOwner`)
1. `publishBriefing(bytes32 briefingId, bytes32 contentHash, uint8 category)`
   - Anchors or updates the `keccak256` content hash and category (`0 = Event`, `1 = News`, `2 = Research`) of an editorial briefing published by the Crypto Forever admin.
   - Preserves any existing `endorsementCount` if updating a briefing's content hash.
2. `setBriefingActive(bytes32 briefingId, bool active)`
   - Enables or disables endorsements for an anchored briefing (e.g., if a post is moved back to draft/archived).
3. `pause()` / `unpause()`
   - Emergency circuit breaker that halts new calls to `activateOrUpdateProfile` and `endorseBriefing`. Does not block view reads.

## Explicit Non-Capabilities
The contract owner **cannot**:
- Accept, hold, transfer, or withdraw BNB or ERC-20/BEP-20 tokens (the contract has no `payable` functions, no `receive`/`fallback`, and no token-transfer calls).
- Mint or transfer Agent IDs or create any custom ERC-20 token.
- Freeze user wallets or revoke a user's Agent ID.
- Forge or delete individual user endorsement records (`hasEndorsed[briefingId][user]`).
