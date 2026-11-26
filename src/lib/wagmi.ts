/**
 * wagmi v3 configuration for Crypto Forever.
 *
 * Supports:
 *  - BNB Smart Chain mainnet (chainId 56) — required chain for authenticated sessions
 *  - BNB Smart Chain testnet (chainId 97) — available for local dev/testing
 *
 * Uses EIP-6963 multi-injected provider discovery + EIP-1193 injected() connector
 * (MetaMask, Binance Wallet, Trust Wallet, etc.).
 * No WalletConnect, no QR-code login, no pairing codes.
 */

import { createConfig, http } from 'wagmi';
import { bsc, bscTestnet } from 'wagmi/chains';
import { injected } from 'wagmi/connectors';

export const wagmiConfig = createConfig({
  chains: [bsc, bscTestnet],
  multiInjectedProviderDiscovery: true,
  connectors: [injected()],
  transports: {
    // Disable automatic retries on public BSC RPCs to prevent rate-limit storms (HTTP 429).
    [bsc.id]: http(undefined, { retryCount: 0 }),
    [bscTestnet.id]: http(undefined, { retryCount: 0 }),
  },
});
