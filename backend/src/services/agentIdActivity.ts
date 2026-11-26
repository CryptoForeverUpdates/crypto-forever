/**
 * services/agentIdActivity.ts
 *
 * Queries genuine on-chain contract interactions from trusted BNB Smart Chain RPC
 * data, deduplicates wallet addresses, and enriches each unique address with its
 * current Agent ID verification status.
 *
 * Strict integrity rules:
 *  - Only genuine on-chain logs from participating contracts are returned.
 *  - Never fabricates, simulates, or manually inflates user activity.
 *  - Off-chain website visits are never mixed into this dataset.
 *  - Never logs RPC URLs or sensitive credentials.
 */
import { createPublicClient, http, parseAbiItem } from 'viem';
import { bsc } from 'viem/chains';
import { verifyAgentId } from './agentIdVerifier.js';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const TRANSFER_EVENT = parseAbiItem(
  'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)',
);

export type AgentIdVerificationStatus = 'Verified' | 'Not Verified' | 'Check Unavailable';

export interface OnChainActivityRecord {
  serialNumber: number;
  address: `0x${string}`;
  agentIdVerified: boolean;
  agentIdHandle: string | null;
  agentIdStatus: AgentIdVerificationStatus;
  contractAddress: `0x${string}`;
  txHash: `0x${string}`;
  blockNumber: number;
  timestamp: string;
}

export interface AgentIdActivityMeta {
  totalUniqueAddresses: number;
  verifiedCount: number;
  scannedFromBlock: number | null;
  scannedToBlock: number | null;
  participatingContracts: `0x${string}`[];
  rpcStatus: 'ok' | 'unavailable';
  rpcMessage: string | null;
  distinctionNote: string;
}

export interface ActivityRpcClient {
  getBlockNumber: () => Promise<bigint>;
  getLogs: (params: {
    address: `0x${string}`;
    event: typeof TRANSFER_EVENT;
    fromBlock: bigint;
    toBlock: bigint;
  }) => Promise<
    Array<{
      address: `0x${string}`;
      transactionHash: `0x${string}` | null;
      blockNumber: bigint | null;
      args: {
        from?: `0x${string}`;
        to?: `0x${string}`;
      };
    }>
  >;
  getBlock: (params: { blockNumber: bigint }) => Promise<{ timestamp: bigint }>;
}

let _client: ActivityRpcClient | null = null;
let _contracts: `0x${string}`[] = ['0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F'];
let _lookbackBlocks = 5000;

export function initAgentIdActivity(
  rpcUrl: string,
  contracts: `0x${string}`[],
  lookbackBlocks = 5000,
): void {
  _contracts = contracts;
  _lookbackBlocks = lookbackBlocks;
  _client = createPublicClient({
    chain: bsc,
    transport: http(rpcUrl, { retryCount: 0 }),
  }) as unknown as ActivityRpcClient;
}

export function _setActivityClientForTest(
  client: ActivityRpcClient | null,
  contracts?: `0x${string}`[],
  lookbackBlocks?: number,
): void {
  _client = client;
  if (contracts) _contracts = contracts;
  if (typeof lookbackBlocks === 'number') _lookbackBlocks = lookbackBlocks;
}

export async function fetchVerifiedOnChainActivity(): Promise<{
  records: Omit<OnChainActivityRecord, 'serialNumber'>[];
  meta: AgentIdActivityMeta;
}> {
  const distinctionNote =
    'Displays genuine on-chain BNB Smart Chain contract interactions only. Off-chain website visits are excluded and never counted.';

  if (!_client) {
    return {
      records: [],
      meta: {
        totalUniqueAddresses: 0,
        verifiedCount: 0,
        scannedFromBlock: null,
        scannedToBlock: null,
        participatingContracts: _contracts,
        rpcStatus: 'unavailable',
        rpcMessage: 'BNB Smart Chain RPC client is not initialized.',
        distinctionNote,
      },
    };
  }

  try {
    const latestBlock = await _client.getBlockNumber();
    const lookback = BigInt(Math.max(1, _lookbackBlocks));
    const fromBlock = latestBlock > lookback ? latestBlock - lookback : BigInt(0);

    // Map keyed by lowercase address to deduplicate participants (keep latest interaction)
    const deduped = new Map<
      string,
      {
        address: `0x${string}`;
        contractAddress: `0x${string}`;
        txHash: `0x${string}`;
        blockNumber: bigint;
      }
    >();

    for (const contractAddress of _contracts) {
      const logs = await _client.getLogs({
        address: contractAddress,
        event: TRANSFER_EVENT,
        fromBlock,
        toBlock: latestBlock,
      });

      for (const log of logs) {
        if (!log.transactionHash || log.blockNumber === null) continue;

        const candidates = [log.args.to, log.args.from].filter(
          (addr): addr is `0x${string}` =>
            typeof addr === 'string' &&
            /^0x[a-fA-F0-9]{40}$/.test(addr) &&
            addr.toLowerCase() !== ZERO_ADDRESS,
        );

        for (const addr of candidates) {
          const key = addr.toLowerCase();
          const existing = deduped.get(key);
          if (!existing || log.blockNumber >= existing.blockNumber) {
            deduped.set(key, {
              address: key as `0x${string}`,
              contractAddress: log.address.toLowerCase() as `0x${string}`,
              txHash: log.transactionHash,
              blockNumber: log.blockNumber,
            });
          }
        }
      }
    }

    // Resolve unique block timestamps once per block
    const blockTimestamps = new Map<string, string>();
    const uniqueBlocks = new Set<bigint>(Array.from(deduped.values(), (d) => d.blockNumber));

    await Promise.all(
      Array.from(uniqueBlocks).map(async (blockNum) => {
        try {
          const block = await _client!.getBlock({ blockNumber: blockNum });
          blockTimestamps.set(
            blockNum.toString(),
            new Date(Number(block.timestamp) * 1000).toISOString(),
          );
        } catch {
          blockTimestamps.set(blockNum.toString(), new Date(0).toISOString());
        }
      }),
    );

    // Enrich each deduplicated address with real Agent ID verification
    const records: Omit<OnChainActivityRecord, 'serialNumber'>[] = [];
    let verifiedCount = 0;

    for (const item of deduped.values()) {
      let agentIdVerified = false;
      let agentIdHandle: string | null = null;
      let agentIdStatus: AgentIdVerificationStatus = 'Not Verified';

      try {
        const res = await verifyAgentId(item.address);
        agentIdVerified = res.hasAgentId;
        agentIdHandle = res.handle;
        agentIdStatus = res.hasAgentId ? 'Verified' : 'Not Verified';
        if (res.hasAgentId) verifiedCount += 1;
      } catch {
        agentIdStatus = 'Check Unavailable';
      }

      records.push({
        address: item.address,
        agentIdVerified,
        agentIdHandle,
        agentIdStatus,
        contractAddress: item.contractAddress,
        txHash: item.txHash,
        blockNumber: Number(item.blockNumber),
        timestamp: blockTimestamps.get(item.blockNumber.toString()) ?? new Date(0).toISOString(),
      });
    }

    return {
      records,
      meta: {
        totalUniqueAddresses: records.length,
        verifiedCount,
        scannedFromBlock: Number(fromBlock),
        scannedToBlock: Number(latestBlock),
        participatingContracts: _contracts,
        rpcStatus: 'ok',
        rpcMessage: null,
        distinctionNote,
      },
    };
  } catch (err) {
    const errName = err instanceof Error ? err.name : 'RpcError';
    console.error(`[agentIdActivity] On-chain log scan failed (${errName})`);
    return {
      records: [],
      meta: {
        totalUniqueAddresses: 0,
        verifiedCount: 0,
        scannedFromBlock: null,
        scannedToBlock: null,
        participatingContracts: _contracts,
        rpcStatus: 'unavailable',
        rpcMessage: 'Unable to query BNB Smart Chain RPC right now. No synthetic records were generated.',
        distinctionNote,
      },
    };
  }
}
