import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ChainSwitchCoordinator,
  REQUIRED_CHAIN_ID,
  classifyChainSwitchError,
} from '../src/lib/chainSwitch.ts';

describe('classifyChainSwitchError', () => {
  it('classifies MetaMask 4001 user rejection', () => {
    const result = classifyChainSwitchError({
      code: 4001,
      message: 'User rejected the request.',
    });
    assert.equal(result.kind, 'user_rejected');
  });

  it('classifies MetaMask 4902 chain not added', () => {
    const result = classifyChainSwitchError({
      code: 4902,
      message: 'Unrecognized chain ID "0x38". Try adding the chain using wallet_addEthereumChain first.',
    });
    assert.equal(result.kind, 'chain_not_added');
  });

  it('classifies -32002 pending wallet request', () => {
    const result = classifyChainSwitchError({
      code: -32002,
      message: 'Request of type wallet_switchEthereumChain already pending for origin.',
    });
    assert.equal(result.kind, 'request_pending');
  });

  it('classifies MetaMask/RPC "Too many requests, please try again later" as rate_limited', () => {
    const result = classifyChainSwitchError({
      code: -32005,
      message: 'Too many requests, please try again later',
    });
    assert.equal(result.kind, 'rate_limited');
  });

  it('unwraps rate-limit error even when wagmi wraps it in UserRejectedRequestError', () => {
    const wrapped = {
      name: 'UserRejectedRequestError',
      message: 'User rejected the request.',
      cause: {
        code: 429,
        details: 'Too many requests, please try again later',
      },
    };
    const result = classifyChainSwitchError(wrapped);
    assert.equal(result.kind, 'rate_limited');
  });
});

describe('ChainSwitchCoordinator', () => {
  it('short-circuits without calling switchChain when already on BSC (56)', async () => {
    const coordinator = new ChainSwitchCoordinator();
    let switchCalls = 0;

    const result = await coordinator.switchToBsc({
      getCurrentChainId: () => REQUIRED_CHAIN_ID,
      switchChain: async () => {
        switchCalls += 1;
      },
      verifyChainId: async () => REQUIRED_CHAIN_ID,
    });

    assert.deepEqual(result, {
      ok: true,
      chainId: 56,
      alreadyOnTarget: true,
    });
    assert.equal(switchCalls, 0);
  });

  it('enforces single-flight lock and suppresses duplicate concurrent switch requests', async () => {
    const coordinator = new ChainSwitchCoordinator();
    let switchCalls = 0;
    let resolveSwitch!: () => void;

    const pendingSwitch = coordinator.switchToBsc({
      getCurrentChainId: () => 1,
      switchChain: () => {
        switchCalls += 1;
        return new Promise<void>((resolve) => {
          resolveSwitch = resolve;
        });
      },
      verifyChainId: async () => 56,
    });

    const duplicate = await coordinator.switchToBsc({
      getCurrentChainId: () => 1,
      switchChain: async () => {
        switchCalls += 1;
      },
      verifyChainId: async () => 56,
    });

    assert.equal(duplicate.ok, false);
    if (!duplicate.ok) {
      assert.equal(duplicate.kind, 'request_pending');
      assert.equal(duplicate.suppressed, true);
    }
    assert.equal(switchCalls, 1);

    resolveSwitch();
    const first = await pendingSwitch;
    assert.deepEqual(first, {
      ok: true,
      chainId: 56,
      alreadyOnTarget: false,
    });
  });

  it('handles 4001 user rejection without retrying', async () => {
    const coordinator = new ChainSwitchCoordinator();
    let switchCalls = 0;

    const result = await coordinator.switchToBsc({
      getCurrentChainId: () => 1,
      switchChain: async () => {
        switchCalls += 1;
        throw { code: 4001, message: 'User rejected the request.' };
      },
      verifyChainId: async () => 1,
    });

    assert.equal(switchCalls, 1);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.kind, 'user_rejected');
    }
  });

  it('handles 4902 by invoking addAndSwitchChain once and verifying chainId 56', async () => {
    const coordinator = new ChainSwitchCoordinator();
    let switchCalls = 0;
    let addCalls = 0;
    let activeChain = 1;

    const result = await coordinator.switchToBsc({
      getCurrentChainId: () => activeChain,
      switchChain: async () => {
        switchCalls += 1;
        throw { code: 4902, message: 'Unrecognized chain ID' };
      },
      addAndSwitchChain: async () => {
        addCalls += 1;
        activeChain = 56;
      },
      verifyChainId: async () => activeChain,
    });

    assert.equal(switchCalls, 1);
    assert.equal(addCalls, 1);
    assert.deepEqual(result, {
      ok: true,
      chainId: 56,
      alreadyOnTarget: false,
    });
  });

  it('does not retry rate-limited requests and enforces cooldown', async () => {
    let fakeNow = 1_000;
    const coordinator = new ChainSwitchCoordinator({
      cooldownMs: 10_000,
      now: () => fakeNow,
    });
    let switchCalls = 0;

    const first = await coordinator.switchToBsc({
      getCurrentChainId: () => 1,
      switchChain: async () => {
        switchCalls += 1;
        throw { code: -32005, message: 'Too many requests, please try again later' };
      },
      verifyChainId: async () => 1,
    });

    assert.equal(switchCalls, 1);
    assert.equal(first.ok, false);
    if (!first.ok) {
      assert.equal(first.kind, 'rate_limited');
    }

    // Immediate retry within cooldown is blocked without hitting MetaMask
    fakeNow += 2_000;
    const second = await coordinator.switchToBsc({
      getCurrentChainId: () => 1,
      switchChain: async () => {
        switchCalls += 1;
      },
      verifyChainId: async () => 56,
    });

    assert.equal(switchCalls, 1);
    assert.equal(second.ok, false);
    if (!second.ok) {
      assert.equal(second.kind, 'rate_limited');
      assert.equal(second.suppressed, true);
    }

    // After cooldown expires, switching works again
    fakeNow += 10_000;
    const third = await coordinator.switchToBsc({
      getCurrentChainId: () => 1,
      switchChain: async () => {
        switchCalls += 1;
      },
      verifyChainId: async () => 56,
    });

    assert.equal(switchCalls, 2);
    assert.deepEqual(third, {
      ok: true,
      chainId: 56,
      alreadyOnTarget: false,
    });
  });

  it('fails verification if wallet remains on wrong chain after switchChain resolves', async () => {
    const coordinator = new ChainSwitchCoordinator();

    const result = await coordinator.switchToBsc({
      getCurrentChainId: () => 1,
      switchChain: async () => {},
      verifyChainId: async () => 1,
    });

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.kind, 'verification_failed');
    }
  });
});
