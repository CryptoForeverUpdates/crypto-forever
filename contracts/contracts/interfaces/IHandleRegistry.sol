// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title IHandleRegistry
 * @notice Minimal interface for the official SPACE ID Agent ID (HandleRegistry)
 *         deployed on BNB Smart Chain Mainnet at:
 *         0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F
 */
interface IHandleRegistry {
    /**
     * @notice Returns 1 if `owner` holds a soulbound Agent ID, or 0 otherwise.
     */
    function balanceOf(address owner) external view returns (uint256);

    /**
     * @notice Returns the handle label (without `.ai` suffix) bound to `owner`.
     */
    function handleOf(address owner) external view returns (string memory);
}
