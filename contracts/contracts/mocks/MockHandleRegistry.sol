// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MockHandleRegistry
 * @notice Local Hardhat & BSC Testnet mock mirroring the official soulbound
 *         SPACE ID Agent ID (`HandleRegistry`) interface for testing ONLY.
 *         Never use this in place of 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F on Mainnet.
 */
contract MockHandleRegistry is ERC721, Ownable {
    mapping(address => string) public handleOf;

    error AddressHasHandle();
    error HandleTaken();
    error Soulbound();

    constructor() ERC721("SPACE ID Agent ID (Mock)", "AI") Ownable(msg.sender) {}

    function mintHandle(string calldata handle, address to) external onlyOwner {
        if (bytes(handleOf[to]).length != 0) revert AddressHasHandle();
        uint256 tokenId = uint256(keccak256(bytes(handle)));
        if (_ownerOf(tokenId) != address(0)) revert HandleTaken();

        handleOf[to] = handle;
        _mint(to, tokenId);
    }

    function _update(
        address to,
        uint256 tokenId,
        address auth
    ) internal override returns (address) {
        if (_ownerOf(tokenId) != address(0)) revert Soulbound();
        return super._update(to, tokenId, auth);
    }

    function approve(address, uint256) public pure override {
        revert Soulbound();
    }

    function setApprovalForAll(address, bool) public pure override {
        revert Soulbound();
    }
}
