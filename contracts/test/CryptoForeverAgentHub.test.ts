import { expect } from 'chai';
import { ethers } from 'hardhat';
import { loadFixture } from '@nomicfoundation/hardhat-toolbox/network-helpers';

describe('CryptoForeverAgentHub', function () {
  async function deployFixture() {
    const [owner, alice, bob, noIdUser, newOwner] = await ethers.getSigners();

    const MockRegistry = await ethers.getContractFactory('MockHandleRegistry');
    const registry = await MockRegistry.deploy();
    await registry.waitForDeployment();

    await registry.mintHandle('alice', alice.address);
    await registry.mintHandle('bob', bob.address);

    const Hub = await ethers.getContractFactory('CryptoForeverAgentHub');
    const hub = await Hub.deploy(await registry.getAddress(), owner.address);
    await hub.waitForDeployment();

    return { hub, registry, owner, alice, bob, noIdUser, newOwner };
  }

  describe('Deployment & Registry Guards', function () {
    it('reverts if registry address is zero or non-contract', async function () {
      const [owner] = await ethers.getSigners();
      const Hub = await ethers.getContractFactory('CryptoForeverAgentHub');

      await expect(
        Hub.deploy(ethers.ZeroAddress, owner.address),
      ).to.be.revertedWithCustomError(Hub, 'InvalidRegistry');

      await expect(
        Hub.deploy(owner.address, owner.address),
      ).to.be.revertedWithCustomError(Hub, 'InvalidRegistry');
    });

    it('reports Agent ID membership accurately via isAgentMember', async function () {
      const { hub, alice, noIdUser } = await loadFixture(deployFixture);

      const [aliceHasId, aliceHandle] = await hub.isAgentMember(alice.address);
      expect(aliceHasId).to.equal(true);
      expect(aliceHandle).to.equal('alice');

      const [guestHasId, guestHandle] = await hub.isAgentMember(noIdUser.address);
      expect(guestHasId).to.equal(false);
      expect(guestHandle).to.equal('');
    });

    it('enforces soulbound property on MockHandleRegistry', async function () {
      const { registry, alice, noIdUser } = await loadFixture(deployFixture);
      const tokenId = ethers.keccak256(ethers.toUtf8Bytes('alice'));

      await expect(
        registry.connect(alice).transferFrom(alice.address, noIdUser.address, tokenId),
      ).to.be.revertedWithCustomError(registry, 'Soulbound');

      await expect(
        registry.connect(alice).approve(noIdUser.address, tokenId),
      ).to.be.revertedWithCustomError(registry, 'Soulbound');
    });
  });

  describe('Agent ID Profile & Watchlist', function () {
    it('rejects wallets without an Agent ID', async function () {
      const { hub, noIdUser } = await loadFixture(deployFixture);

      await expect(
        hub.connect(noIdUser).activateOrUpdateProfile(['BTC', 'ETH'], 7),
      ).to.be.revertedWithCustomError(hub, 'AgentIdRequired');
    });

    it('allows Agent ID holders to save and update watchlist preferences', async function () {
      const { hub, alice } = await loadFixture(deployFixture);

      await expect(
        hub.connect(alice).activateOrUpdateProfile(['BTC', 'BNB', 'ETH'], 5),
      )
        .to.emit(hub, 'MemberProfileUpdated')
        .withArgs(alice.address, 'alice', 5, 3, (v: bigint) => v > 0n);

      const profile = await hub.profiles(alice.address);
      expect(profile.checkInCount).to.equal(1n);
      expect(profile.categoryMask).to.equal(5);
      expect(await hub.totalMembers()).to.equal(1n);

      const savedWatchlist = await hub.getMemberWatchlist(alice.address);
      expect(savedWatchlist).to.deep.equal(['BTC', 'BNB', 'ETH']);

      // Updating profile again keeps totalMembers at 1 and increments checkInCount
      await hub.connect(alice).activateOrUpdateProfile(['SOL'], 2);
      const updated = await hub.profiles(alice.address);
      expect(updated.checkInCount).to.equal(2n);
      expect(updated.categoryMask).to.equal(2);
      expect(await hub.totalMembers()).to.equal(1n);
      expect(await hub.getMemberWatchlist(alice.address)).to.deep.equal(['SOL']);
    });

    it('validates categoryMask and watchlist symbol bounds', async function () {
      const { hub, alice } = await loadFixture(deployFixture);

      await expect(
        hub.connect(alice).activateOrUpdateProfile(['BTC'], 8),
      ).to.be.revertedWithCustomError(hub, 'InvalidCategoryMask');

      const elevenSymbols = Array.from({ length: 11 }, (_, i) => `COIN${i}`);
      await expect(
        hub.connect(alice).activateOrUpdateProfile(elevenSymbols, 7),
      ).to.be.revertedWithCustomError(hub, 'TooManySymbols');

      await expect(
        hub.connect(alice).activateOrUpdateProfile([''], 7),
      ).to.be.revertedWithCustomError(hub, 'InvalidSymbol');

      await expect(
        hub.connect(alice).activateOrUpdateProfile(['VERYLONGSYMBOL13'], 7),
      ).to.be.revertedWithCustomError(hub, 'InvalidSymbol');
    });
  });

  describe('Briefing Anchoring & Sybil-Resistant Endorsements', function () {
    const briefingId = ethers.keccak256(ethers.toUtf8Bytes('post-l2-summit-2026'));
    const contentHash = ethers.keccak256(ethers.toUtf8Bytes('briefing-v1-body'));
    const updatedHash = ethers.keccak256(ethers.toUtf8Bytes('briefing-v2-body'));

    it('restricts publishBriefing and setBriefingActive to owner', async function () {
      const { hub, alice } = await loadFixture(deployFixture);

      await expect(
        hub.connect(alice).publishBriefing(briefingId, contentHash, 0),
      ).to.be.revertedWithCustomError(hub, 'OwnableUnauthorizedAccount');

      await expect(
        hub.connect(alice).setBriefingActive(briefingId, false),
      ).to.be.revertedWithCustomError(hub, 'OwnableUnauthorizedAccount');
    });

    it('validates briefing anchor inputs', async function () {
      const { hub, owner } = await loadFixture(deployFixture);

      await expect(
        hub.connect(owner).publishBriefing(ethers.ZeroHash, contentHash, 0),
      ).to.be.revertedWithCustomError(hub, 'InvalidBriefingId');

      await expect(
        hub.connect(owner).publishBriefing(briefingId, ethers.ZeroHash, 0),
      ).to.be.revertedWithCustomError(hub, 'InvalidContentHash');

      await expect(
        hub.connect(owner).publishBriefing(briefingId, contentHash, 3),
      ).to.be.revertedWithCustomError(hub, 'InvalidCategory');
    });

    it('allows Agent ID holders to endorse once and preserves counts on hash update', async function () {
      const { hub, owner, alice, bob, noIdUser } = await loadFixture(deployFixture);

      await expect(hub.connect(owner).publishBriefing(briefingId, contentHash, 1))
        .to.emit(hub, 'BriefingAnchored');

      await expect(
        hub.connect(noIdUser).endorseBriefing(briefingId),
      ).to.be.revertedWithCustomError(hub, 'AgentIdRequired');

      await expect(hub.connect(alice).endorseBriefing(briefingId))
        .to.emit(hub, 'BriefingEndorsed')
        .withArgs(briefingId, alice.address, 'alice', 1);

      // Double endorsement by same Agent ID reverts
      await expect(
        hub.connect(alice).endorseBriefing(briefingId),
      ).to.be.revertedWithCustomError(hub, 'AlreadyEndorsed');

      await hub.connect(bob).endorseBriefing(briefingId);
      expect(await hub.totalEndorsements()).to.equal(2n);
      expect(await hub.totalMembers()).to.equal(2n);

      // Admin updates content hash; existing endorsements remain intact
      await hub.connect(owner).publishBriefing(briefingId, updatedHash, 1);
      const anchor = await hub.getBriefing(briefingId);
      expect(anchor.contentHash).to.equal(updatedHash);
      expect(anchor.endorsementCount).to.equal(2n);
      expect(await hub.totalBriefings()).to.equal(1n);
    });

    it('blocks endorsements for nonexistent or deactivated briefings', async function () {
      const { hub, owner, alice } = await loadFixture(deployFixture);

      await expect(
        hub.connect(alice).endorseBriefing(briefingId),
      ).to.be.revertedWithCustomError(hub, 'BriefingNotFound');

      await hub.connect(owner).publishBriefing(briefingId, contentHash, 0);
      await hub.connect(owner).setBriefingActive(briefingId, false);

      await expect(
        hub.connect(alice).endorseBriefing(briefingId),
      ).to.be.revertedWithCustomError(hub, 'BriefingInactive');
    });
  });

  describe('Pause & Two-Step Ownership Controls', function () {
    it('halts user writes when paused and allows reads', async function () {
      const { hub, owner, alice } = await loadFixture(deployFixture);
      const briefingId = ethers.keccak256(ethers.toUtf8Bytes('b1'));
      const contentHash = ethers.keccak256(ethers.toUtf8Bytes('h1'));

      await hub.connect(owner).publishBriefing(briefingId, contentHash, 2);
      await hub.connect(owner).pause();

      await expect(
        hub.connect(alice).activateOrUpdateProfile(['BTC'], 1),
      ).to.be.revertedWithCustomError(hub, 'EnforcedPause');

      await expect(
        hub.connect(alice).endorseBriefing(briefingId),
      ).to.be.revertedWithCustomError(hub, 'EnforcedPause');

      // Reads continue to work while paused
      const [hasId, handle] = await hub.isAgentMember(alice.address);
      expect(hasId).to.equal(true);
      expect(handle).to.equal('alice');

      await hub.connect(owner).unpause();
      await hub.connect(alice).endorseBriefing(briefingId);
      expect(await hub.totalEndorsements()).to.equal(1n);
    });

    it('uses Ownable2Step for safe ownership transfer', async function () {
      const { hub, owner, newOwner } = await loadFixture(deployFixture);

      await hub.connect(owner).transferOwnership(newOwner.address);
      expect(await hub.owner()).to.equal(owner.address);

      await hub.connect(newOwner).acceptOwnership();
      expect(await hub.owner()).to.equal(newOwner.address);
    });
  });
});
