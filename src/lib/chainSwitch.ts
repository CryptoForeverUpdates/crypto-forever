/**
 * Safe BSC (Chain ID 56) network switching coordinator & error classifier.
 *
 * Prevents MetaMask "Too many requests, please try again later" (-32005 / 429)
 * and duplicate pending prompt (-32002) errors by:
 *  1. Enforcing a single-flight lock (only one switch request at a time).
 *  2. Checking the current chainId before requesting a switch.
 *  3. Never automatically retrying rate-limited, pending, or rejected requests.
 *  4. Enforcing a cooldown window after rate-limit responses.
 *  5. Classifying 4001 (user rejected), 4902 (chain not added), -32002 (pending),
 *     and rate-limit errors separately, including unwrapping nested wagmi causes.
 *  6. Verifying chainId === 56 after switching.
 */

export const REQUIRED_CHAIN_ID = 56;
export const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 15_000;

export const BSC_MAINNET_ADD_CHAIN_PARAMS = {
  chainId: '0x38',
  chainName: 'BNB Smart Chain',
  nativeCurrency: {
    name: 'BNB',
    symbol: 'BNB',
    decimals: 18,
  },
  rpcUrls: ['https://bsc-dataseed.binance.org'],
  blockExplorerUrls: ['https://bscscan.com'],
} as const;

export type ChainSwitchErrorKind =
  | 'user_rejected'
  | 'chain_not_added'
  | 'request_pending'
  | 'rate_limited'
  | 'verification_failed'
  | 'unknown';

export interface ClassifiedChainSwitchError {
  kind: ChainSwitchErrorKind;
  message: string;
}

export interface SwitchToBscDeps {
  getCurrentChainId: () => number | undefined;
  switchChain: (chainId: number) => Promise<void>;
  verifyChainId: () => Promise<number | undefined>;
  addAndSwitchChain?: () => Promise<void>;
}

export type SwitchToBscResult =
  | {
      ok: true;
      chainId: number;
      alreadyOnTarget: boolean;
    }
  | {
      ok: false;
      kind: ChainSwitchErrorKind;
      message: string;
      suppressed?: boolean;
      retryAfterMs?: number;
    };

interface ErrorLike {
  code?: unknown;
  message?: unknown;
  shortMessage?: unknown;
  details?: unknown;
  name?: unknown;
  cause?: unknown;
  data?: {
    code?: unknown;
    originalError?: {
      code?: unknown;
      message?: unknown;
    };
  };
}

function collectErrorSignals(error: unknown): {
  codes: number[];
  texts: string[];
} {
  const codes: number[] = [];
  const texts: string[] = [];
  const visited = new Set<unknown>();
  let current: unknown = error;
  let depth = 0;

  while (current && typeof current === 'object' && !visited.has(current) && depth < 8) {
    visited.add(current);
    const err = current as ErrorLike;

    if (typeof err.code === 'number') codes.push(err.code);
    if (typeof err.data?.code === 'number') codes.push(err.data.code);
    if (typeof err.data?.originalError?.code === 'number') {
      codes.push(err.data.originalError.code);
    }

    for (const field of [
      err.name,
      err.message,
      err.shortMessage,
      err.details,
      err.data?.originalError?.message,
    ]) {
      if (typeof field === 'string' && field.trim().length > 0) {
        texts.push(field);
      }
    }

    current = err.cause;
    depth += 1;
  }

  if (typeof error === 'string' && error.trim().length > 0) {
    texts.push(error);
  }

  return { codes, texts };
}

/**
 * Classifies MetaMask / EIP-1193 / wagmi chain-switch errors.
 *
 * Order matters: wagmi's injected connector wraps errors thrown during
 * `wallet_addEthereumChain` (4902 fallback) inside `UserRejectedRequestError`,
 * so we inspect nested codes/messages for rate limits, pending requests, and
 * 4902 BEFORE falling back to `user_rejected`.
 */
export function classifyChainSwitchError(error: unknown): ClassifiedChainSwitchError {
  const { codes, texts } = collectErrorSignals(error);
  const combined = texts.join(' | ').toLowerCase();

  if (
    codes.includes(-32005) ||
    codes.includes(429) ||
    combined.includes('too many requests') ||
    combined.includes('rate limit') ||
    combined.includes('rate-limit') ||
    combined.includes('http 429') ||
    combined.includes('status 429') ||
    combined.includes('try again later')
  ) {
    return {
      kind: 'rate_limited',
      message:
        'MetaMask or the BNB RPC is rate-limiting requests (Too many requests). Please wait a few seconds before trying again.',
    };
  }

  if (
    codes.includes(-32002) ||
    combined.includes('already pending') ||
    combined.includes('request of type')
  ) {
    return {
      kind: 'request_pending',
      message:
        'A network switch request is already pending in MetaMask. Open your wallet extension to approve or dismiss it.',
    };
  }

  if (
    codes.includes(4902) ||
    combined.includes('4902') ||
    combined.includes('unrecognized chain') ||
    combined.includes('chain not added') ||
    combined.includes('wallet_addethereumchain')
  ) {
    return {
      kind: 'chain_not_added',
      message:
        'BNB Smart Chain (Chain ID 56) is not configured in your wallet yet. Confirm adding BNB Smart Chain in MetaMask to switch.',
    };
  }

  if (
    codes.includes(4001) ||
    combined.includes('user rejected') ||
    combined.includes('user denied') ||
    combined.includes('rejected the request')
  ) {
    return {
      kind: 'user_rejected',
      message:
        'Network switch was cancelled in your wallet. Approve switching to BNB Smart Chain (56) when ready.',
    };
  }

  const firstUsefulText = texts.find((t) => !t.startsWith('UserRejectedRequestError'));
  return {
    kind: 'unknown',
    message:
      firstUsefulText ??
      'Unable to switch to BNB Smart Chain (Chain ID 56). Please switch networks in MetaMask and try again.',
  };
}

export interface ChainSwitchCoordinatorOptions {
  cooldownMs?: number;
  now?: () => number;
}

export class ChainSwitchCoordinator {
  private inFlight = false;
  private cooldownUntil = 0;
  private readonly cooldownMs: number;
  private readonly now: () => number;

  constructor(options: ChainSwitchCoordinatorOptions = {}) {
    this.cooldownMs = options.cooldownMs ?? DEFAULT_RATE_LIMIT_COOLDOWN_MS;
    this.now = options.now ?? (() => Date.now());
  }

  isInFlight(): boolean {
    return this.inFlight;
  }

  getCooldownUntil(): number {
    return this.cooldownUntil;
  }

  reset(): void {
    this.inFlight = false;
    this.cooldownUntil = 0;
  }

  async switchToBsc(deps: SwitchToBscDeps): Promise<SwitchToBscResult> {
    if (this.inFlight) {
      return {
        ok: false,
        kind: 'request_pending',
        message:
          'A network switch to BNB Smart Chain (56) is already in progress. Check MetaMask.',
        suppressed: true,
      };
    }

    const currentTime = this.now();
    if (currentTime < this.cooldownUntil) {
      const retryAfterMs = this.cooldownUntil - currentTime;
      return {
        ok: false,
        kind: 'rate_limited',
        message:
          'MetaMask or the BNB RPC is rate-limiting requests. Please wait a few seconds before trying again.',
        suppressed: true,
        retryAfterMs,
      };
    }

    const currentChainId = deps.getCurrentChainId();
    if (currentChainId === REQUIRED_CHAIN_ID) {
      return {
        ok: true,
        chainId: REQUIRED_CHAIN_ID,
        alreadyOnTarget: true,
      };
    }

    this.inFlight = true;
    try {
      await deps.switchChain(REQUIRED_CHAIN_ID);
      const verifiedChainId = await deps.verifyChainId();
      if (verifiedChainId !== REQUIRED_CHAIN_ID) {
        return {
          ok: false,
          kind: 'verification_failed',
          message:
            'Wallet did not switch to BNB Smart Chain (Chain ID 56). Please confirm Chain ID 56 in MetaMask.',
        };
      }

      return {
        ok: true,
        chainId: REQUIRED_CHAIN_ID,
        alreadyOnTarget: false,
      };
    } catch (err) {
      const classified = classifyChainSwitchError(err);

      if (classified.kind === 'chain_not_added' && deps.addAndSwitchChain) {
        try {
          await deps.addAndSwitchChain();
          const verifiedChainId = await deps.verifyChainId();
          if (verifiedChainId !== REQUIRED_CHAIN_ID) {
            return {
              ok: false,
              kind: 'verification_failed',
              message:
                'BNB Smart Chain was added, but the wallet is not on Chain ID 56. Please switch to Chain ID 56 in MetaMask.',
            };
          }
          return {
            ok: true,
            chainId: REQUIRED_CHAIN_ID,
            alreadyOnTarget: false,
          };
        } catch (addErr) {
          const addClassified = classifyChainSwitchError(addErr);
          if (addClassified.kind === 'rate_limited') {
            this.cooldownUntil = this.now() + this.cooldownMs;
          }
          return {
            ok: false,
            kind: addClassified.kind,
            message: addClassified.message,
          };
        }
      }

      if (classified.kind === 'rate_limited') {
        this.cooldownUntil = this.now() + this.cooldownMs;
      }

      return {
        ok: false,
        kind: classified.kind,
        message: classified.message,
      };
    } finally {
      this.inFlight = false;
    }
  }
}

export const bscChainSwitchCoordinator = new ChainSwitchCoordinator();
