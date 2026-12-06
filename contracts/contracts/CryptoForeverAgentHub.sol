// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IHandleRegistry} from "./interfaces/IHandleRegistry.sol";

/**
 * @title CryptoForeverAgentHub
 * @notice Minimal, non-custodial, zero-token utility contract for Crypto Forever
 *         on BNB Smart Chain. Gates member actions using the official soulbound
 *         SPACE ID Agent ID registry (`HandleRegistry`).
 *
 * Owner Permissions Disclosure:
 * - Owner can anchor/update editorial briefing hashes (`publishBriefing`).
 * - Owner can activate/deactivate briefing anchors (`setBriefingActive`).
 * - Owner can pause/unpause new user interactions (`pause` / `unpause`).
 * - Owner CANNOT hold, transfer, or withdraw user funds (contract is non-payable),
 *   mint tokens, or alter past user endorsements.
 */
contract CryptoForeverAgentHub is Ownable2Step, Pausable {
    uint8 public constant MAX_WATCHLIST_SYMBOLS = 10;
    uint8 public constant MAX_SYMBOL_LENGTH = 12;
    uint8 public constant CATEGORY_ALL_MASK = 0x07; // bit 0: Event, bit 1: News, bit 2: Reserved
    uint8 public constant MAX_CATEGORY_ID = 2; // 0: Event, 1: News, 2: Reserved

    struct MemberProfile {
        uint64 joinedAt;
        uint64 lastActiveAt;
        uint32 checkInCount;
        uint8 categoryMask;
    }

    struct BriefingAnchor {
        bytes32 contentHash;
        uint64 publishedAt;
        uint32 endorsementCount;
        uint8 category;
        bool active;
    }

    IHandleRegistry public immutable agentIdRegistry;

    mapping(address => MemberProfile) public profiles;
    mapping(address => string[]) private _watchlists;
    mapping(bytes32 => BriefingAnchor) public briefings;
    mapping(bytes32 => mapping(address => bool)) public hasEndorsed;

    uint256 public totalMembers;
    uint256 public totalBriefings;
    uint256 public totalEndorsements;

    event MemberProfileUpdated(
        address indexed member,
        string handle,
        uint8 categoryMask,
        uint256 symbolCount,
        uint256 timestamp
    );

    event BriefingAnchored(
        bytes32 indexed briefingId,
        bytes32 contentHash,
        uint8 category,
        uint256 timestamp
    );

    event BriefingStatusUpdated(bytes32 indexed briefingId, bool active);

    event BriefingEndorsed(
        bytes32 indexed briefingId,
        address indexed member,
        string handle,
        uint32 totalBriefingEndorsements
    );

    error InvalidRegistry();
    error AgentIdRequired();
    error InvalidCategoryMask();
    error TooManySymbols();
    error InvalidSymbol();
    error InvalidBriefingId();
    error InvalidContentHash();
    error InvalidCategory();
    error BriefingNotFound();
    error BriefingInactive();
    error AlreadyEndorsed();

    constructor(address initialRegistry, address initialOwner) Ownable(initialOwner) {
        if (initialRegistry == address(0) || initialRegistry.code.length == 0) {
            revert InvalidRegistry();
        }
        agentIdRegistry = IHandleRegistry(initialRegistry);
    }

    /**
     * @notice Activates or updates a caller's on-chain watchlist & briefing preferences.
     *         Requires the caller to hold a soulbound Agent ID.
     */
    function activateOrUpdateProfile(
        string[] calldata trackedSymbols,
        uint8 categoryMask
    ) external whenNotPaused {
        string memory handle = _requireAgentId(msg.sender);

        if (categoryMask > CATEGORY_ALL_MASK) {
            revert InvalidCategoryMask();
        }
        if (trackedSymbols.length > MAX_WATCHLIST_SYMBOLS) {
            revert TooManySymbols();
        }

        delete _watchlists[msg.sender];
        string[] storage list = _watchlists[msg.sender];
        for (uint256 i = 0; i < trackedSymbols.length; ++i) {
            uint256 len = bytes(trackedSymbols[i]).length;
            if (len == 0 || len > MAX_SYMBOL_LENGTH) {
                revert InvalidSymbol();
            }
            list.push(trackedSymbols[i]);
        }

        MemberProfile storage profile = profiles[msg.sender];
        if (profile.joinedAt == 0) {
            profile.joinedAt = uint64(block.timestamp);
            unchecked {
                totalMembers += 1;
            }
        }
        profile.lastActiveAt = uint64(block.timestamp);
        profile.checkInCount += 1;
        profile.categoryMask = categoryMask;

        emit MemberProfileUpdated(
            msg.sender,
            handle,
            categoryMask,
            trackedSymbols.length,
            block.timestamp
        );
    }

    /**
     * @notice Anchors or updates a published Events & News briefing hash on-chain.
     */
    function publishBriefing(
        bytes32 briefingId,
        bytes32 contentHash,
        uint8 category
    ) external onlyOwner {
        if (briefingId == bytes32(0)) revert InvalidBriefingId();
        if (contentHash == bytes32(0)) revert InvalidContentHash();
        if (category > MAX_CATEGORY_ID) revert InvalidCategory();

        BriefingAnchor storage anchor = briefings[briefingId];
        if (anchor.publishedAt == 0) {
            anchor.publishedAt = uint64(block.timestamp);
            unchecked {
                totalBriefings += 1;
            }
        }
        anchor.contentHash = contentHash;
        anchor.category = category;
        anchor.active = true;

        emit BriefingAnchored(briefingId, contentHash, category, block.timestamp);
    }

    /**
     * @notice Activates or deactivates an existing briefing anchor.
     */
    function setBriefingActive(bytes32 briefingId, bool active) external onlyOwner {
        BriefingAnchor storage anchor = briefings[briefingId];
        if (anchor.publishedAt == 0) revert BriefingNotFound();

        anchor.active = active;
        emit BriefingStatusUpdated(briefingId, active);
    }

    /**
     * @notice Records a single Sybil-resistant endorsement for an active briefing.
     *         Limited to one endorsement per soulbound Agent ID holder.
     */
    function endorseBriefing(bytes32 briefingId) external whenNotPaused {
        string memory handle = _requireAgentId(msg.sender);

        BriefingAnchor storage anchor = briefings[briefingId];
        if (anchor.publishedAt == 0) revert BriefingNotFound();
        if (!anchor.active) revert BriefingInactive();
        if (hasEndorsed[briefingId][msg.sender]) revert AlreadyEndorsed();

        hasEndorsed[briefingId][msg.sender] = true;
        anchor.endorsementCount += 1;
        unchecked {
            totalEndorsements += 1;
        }

        MemberProfile storage profile = profiles[msg.sender];
        if (profile.joinedAt == 0) {
            profile.joinedAt = uint64(block.timestamp);
            unchecked {
                totalMembers += 1;
            }
        }
        profile.lastActiveAt = uint64(block.timestamp);
        profile.checkInCount += 1;

        emit BriefingEndorsed(
            briefingId,
            msg.sender,
            handle,
            anchor.endorsementCount
        );
    }

    /**
     * @notice Emergency circuit breaker halting new profile updates and endorsements.
     */
    function pause() external onlyOwner {
        _pause();
    }

    /**
     * @notice Resumes profile updates and endorsements after a pause.
     */
    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @notice Returns whether `account` holds an Agent ID and its handle label.
     */
    function isAgentMember(
        address account
    ) external view returns (bool hasId, string memory handle) {
        if (agentIdRegistry.balanceOf(account) > 0) {
            return (true, agentIdRegistry.handleOf(account));
        }
        return (false, "");
    }

    /**
     * @notice Returns the saved coin symbol watchlist for `account`.
     */
    function getMemberWatchlist(
        address account
    ) external view returns (string[] memory) {
        return _watchlists[account];
    }

    /**
     * @notice Returns full anchor metadata for `briefingId`.
     */
    function getBriefing(
        bytes32 briefingId
    ) external view returns (BriefingAnchor memory) {
        return briefings[briefingId];
    }

    function _requireAgentId(address account) private view returns (string memory) {
        if (agentIdRegistry.balanceOf(account) == 0) {
            revert AgentIdRequired();
        }
        return agentIdRegistry.handleOf(account);
    }
}
