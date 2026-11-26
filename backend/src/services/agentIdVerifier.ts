/**
 * services/agentIdVerifier.ts
 *
 * Verifies Agent ID ownership for a connected wallet address.
 * Uses viem to read the official HandleRegistry contract on BNB Smart Chain.
 *
 * CRITICAL CONSTRAINT:
 *   - Only exposes the caller's OWN Agent ID handle.
 *   - Never exposes ownerOfHandle() as a public lookup tool.
 *   - Cached with a 60-second TTL to reduce RPC load.
 */
import { createPublicClient, http } from 'viem';
import { bsc } from 'viem/chains';

/** Minimal ABI — only the two functions we call. */
const HANDLE_REGISTRY_ABI = [
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'owner', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'handleOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'owner', type: 'address' }],
    outputs: [{ name: '', type: 'string' }],
  },
] as const;

interface CacheEntry {
  handle: string | null;
  expiresAt: number;
}

const CACHE_TTL_MS = 60_000; // 60 seconds
const cache = new Map<string, CacheEntry>();

export interface AgentIdResult {
  hasAgentId: boolean;
  handle: string | null; // handle without .ai suffix, or null
}

let _client: ReturnType<typeof createPublicClient> | null = null;
let _registryAddress: `0x${string}` = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F';

export function initAgentIdVerifier(rpcUrl: string, registryAddress: `0x${string}`): void {
  _registryAddress = registryAddress;
  _client = createPublicClient({
    chain: bsc,
    transport: http(rpcUrl),
  });
}

/** For test isolation — inject a mock client. */
export function _setClientForTest(client: ReturnType<typeof createPublicClient>, address?: `0x${string}`): void {
  _client = client;
  if (address) _registryAddress = address;
  cache.clear();
}

export async function verifyAgentId(address: `0x${string}`): Promise<AgentIdResult> {
  const normalised = address.toLowerCase() as `0x${string}`;

  // Return cached result if fresh
  const cached = cache.get(normalised);
  if (cached && cached.expiresAt > Date.now()) {
    return { hasAgentId: cached.handle !== null, handle: cached.handle };
  }

  if (!_client) {
    throw new Error('AgentIdVerifier not initialised — call initAgentIdVerifier() first.');
  }

  try {
    const balance = await _client.readContract({
      address: _registryAddress,
      abi: HANDLE_REGISTRY_ABI,
      functionName: 'balanceOf',
      args: [address],
    });

    if (balance === BigInt(0)) {
      cache.set(normalised, { handle: null, expiresAt: Date.now() + CACHE_TTL_MS });
      return { hasAgentId: false, handle: null };
    }

    const handle = await _client.readContract({
      address: _registryAddress,
      abi: HANDLE_REGISTRY_ABI,
      functionName: 'handleOf',
      args: [address],
    });

    const result: CacheEntry = {
      handle: handle || null,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    cache.set(normalised, result);
    return { hasAgentId: true, handle: result.handle };
  } catch (err) {
    // On RPC error, do not cache — allow retry next request.
    // Never log raw error objects or RPC URLs/credentials.
    const errName = err instanceof Error ? err.name : 'UnknownError';
    console.error(`[agentIdVerifier] RPC check failed (${errName}) for ${normalised.slice(0, 10)}...`);
    throw err;
  }
}

/** Clear in-memory cache (useful for testing). */
export function clearCache(): void {
  cache.clear();
}
