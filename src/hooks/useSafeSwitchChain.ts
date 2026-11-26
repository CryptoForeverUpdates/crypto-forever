/**
 * useSafeSwitchChain — explicit user-click hook for switching to BSC (56).
 *
 * Uses a shared store + ChainSwitchCoordinator so multiple mounted WalletConnect
 * instances (desktop + mobile) share the exact same single-flight lock,
 * cooldown state, and user-facing error message.
 */

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { getAccount } from 'wagmi/actions';
import { useAccount, useConfig, useSwitchChain } from 'wagmi';
import {
  BSC_MAINNET_ADD_CHAIN_PARAMS,
  REQUIRED_CHAIN_ID,
  bscChainSwitchCoordinator,
  type ChainSwitchErrorKind,
} from '../lib/chainSwitch';

interface SwitchUiState {
  isSwitching: boolean;
  isCoolingDown: boolean;
  error: string | null;
  errorKind: ChainSwitchErrorKind | null;
  cooldownUntil: number;
}

let sharedState: SwitchUiState = {
  isSwitching: false,
  isCoolingDown: false,
  error: null,
  errorKind: null,
  cooldownUntil: 0,
};

const listeners = new Set<() => void>();

function setSharedState(
  updater: SwitchUiState | ((prev: SwitchUiState) => SwitchUiState),
): void {
  sharedState = typeof updater === 'function' ? updater(sharedState) : updater;
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): SwitchUiState {
  return sharedState;
}

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

export interface UseSafeSwitchChainReturn {
  switchToBsc: () => Promise<void>;
  isSwitching: boolean;
  isCoolingDown: boolean;
  error: string | null;
  errorKind: ChainSwitchErrorKind | null;
  clearError: () => void;
}

export function useSafeSwitchChain(): UseSafeSwitchChainReturn {
  const { chainId, isConnected, connector } = useAccount();
  const config = useConfig();
  const { switchChainAsync } = useSwitchChain();
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  // Clear stale errors once we are on BSC (56) or disconnected
  useEffect(() => {
    if (!isConnected || chainId === REQUIRED_CHAIN_ID) {
      if (sharedState.error !== null || sharedState.isSwitching) {
        setSharedState((prev) => ({
          ...prev,
          isSwitching: false,
          error: null,
          errorKind: null,
        }));
      }
    }
  }, [isConnected, chainId]);

  // Re-render once cooldown expires so the button re-enables automatically
  useEffect(() => {
    if (!state.isCoolingDown) return;
    const remainingMs = Math.max(0, state.cooldownUntil - Date.now());
    const timer = window.setTimeout(() => {
      setSharedState((prev) => ({
        ...prev,
        isCoolingDown: false,
      }));
    }, remainingMs + 50);
    return () => window.clearTimeout(timer);
  }, [state.isCoolingDown, state.cooldownUntil]);

  const clearError = useCallback(() => {
    setSharedState((prev) => ({
      ...prev,
      error: null,
      errorKind: null,
    }));
  }, []);

  const switchToBsc = useCallback(async () => {
    if (bscChainSwitchCoordinator.isInFlight()) {
      return;
    }

    setSharedState((prev) => ({
      ...prev,
      isSwitching: true,
      error: null,
      errorKind: null,
    }));

    const result = await bscChainSwitchCoordinator.switchToBsc({
      getCurrentChainId: () => getAccount(config).chainId ?? chainId,
      switchChain: async (targetChainId) => {
        await switchChainAsync({ chainId: targetChainId });
      },
      verifyChainId: async () => {
        const accountChainId = getAccount(config).chainId;
        if (accountChainId === REQUIRED_CHAIN_ID) {
          return accountChainId;
        }
        if (connector && typeof connector.getChainId === 'function') {
          try {
            return await connector.getChainId();
          } catch {
            return accountChainId;
          }
        }
        return accountChainId;
      },
      addAndSwitchChain: async () => {
        if (!connector || typeof connector.getProvider !== 'function') {
          throw new Error('No active wallet provider found to add BNB Smart Chain.');
        }
        const provider = (await connector.getProvider()) as Eip1193Provider | undefined;
        if (!provider || typeof provider.request !== 'function') {
          throw new Error('No EIP-1193 wallet provider available.');
        }
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [BSC_MAINNET_ADD_CHAIN_PARAMS],
        });
      },
    });

    const cooldownUntil = bscChainSwitchCoordinator.getCooldownUntil();
    const isCoolingDown = cooldownUntil > Date.now();

    if (result.ok) {
      setSharedState({
        isSwitching: false,
        isCoolingDown,
        error: null,
        errorKind: null,
        cooldownUntil,
      });
      return;
    }

    setSharedState({
      isSwitching: false,
      isCoolingDown,
      error: result.message,
      errorKind: result.kind,
      cooldownUntil,
    });
  }, [chainId, config, connector, switchChainAsync]);

  return {
    switchToBsc,
    isSwitching: state.isSwitching,
    isCoolingDown: state.isCoolingDown,
    error: state.error,
    errorKind: state.errorKind,
    clearError,
  };
}
