import type { EditorialPost } from '../types/eventsNews';

function createEditorialSvgCover(
  eyebrow: string,
  headline: string,
  accentHex: string,
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#071126"/>
        <stop offset="55%" stop-color="#0c1b3a"/>
        <stop offset="100%" stop-color="#060d1f"/>
      </linearGradient>
      <radialGradient id="glow" cx="78%" cy="24%" r="55%">
        <stop offset="0%" stop-color="${accentHex}" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="${accentHex}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="960" height="540" fill="url(#bg)"/>
    <rect width="960" height="540" fill="url(#glow)"/>
    <g stroke="rgba(148,163,184,0.12)" stroke-width="1">
      <line x1="0" y1="135" x2="960" y2="135"/>
      <line x1="0" y1="270" x2="960" y2="270"/>
      <line x1="0" y1="405" x2="960" y2="405"/>
      <line x1="240" y1="0" x2="240" y2="540"/>
      <line x1="480" y1="0" x2="480" y2="540"/>
      <line x1="720" y1="0" x2="720" y2="540"/>
    </g>
    <path d="M520 390 L600 340 L670 362 L745 275 L825 298 L910 190" fill="none" stroke="${accentHex}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="910" cy="190" r="8" fill="${accentHex}"/>
    <rect x="64" y="72" width="180" height="34" rx="17" fill="${accentHex}" fill-opacity="0.16" stroke="${accentHex}" stroke-opacity="0.5"/>
    <text x="154" y="94" text-anchor="middle" fill="${accentHex}" font-family="Inter,Segoe UI,sans-serif" font-size="14" font-weight="700" letter-spacing="1.4">${eyebrow}</text>
    <text x="64" y="210" fill="#f8fafc" font-family="Inter,Segoe UI,sans-serif" font-size="40" font-weight="800">${headline}</text>
    <text x="64" y="458" fill="#94a3b8" font-family="Inter,Segoe UI,sans-serif" font-size="18" font-weight="600">CRYPTO FOREVER  •  MEMBER INTELLIGENCE BRIEFING</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const SEED_POSTS: EditorialPost[] = [
  {
    id: 'post-l2-summit-2026',
    title: 'Global Layer-2 Scaling & Institutional Liquidity Summit',
    category: 'Event',
    summary:
      'Keynote schedule, sequencer decentralization milestones, and institutional custody announcements tracked for Crypto Forever members.',
    content:
      'Protocol architects from major Ethereum rollups and modular data-availability networks are convening to outline cross-rollup fast finality standards and unified liquidity routing.\n\nMember highlights to monitor:\n• Shared sequencing benchmarks targeting sub-second cross-chain settlement confirmations.\n• Institutional custody compliance frameworks for tokenized treasury pools.\n• Ecosystem developer grants opening in Q1 following the keynote.',
    imageUrl: createEditorialSvgCover(
      'GLOBAL EVENT',
      'Layer-2 Liquidity Summit',
      '#10b981',
    ),
    externalUrl: 'https://ethereum.org/en/roadmap/',
    externalLinkLabel: 'View Protocol Roadmap Reference',
    eventDate: '2026-12-10',
    status: 'published',
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-24T11:30:00.000Z',
    publishedAt: '2026-11-24T11:30:00.000Z',
  },
  {
    id: 'post-etf-liquidity-brief',
    title: 'Spot Crypto ETP Liquidity Flows & Stablecoin Velocity Report',
    category: 'News',
    summary:
      'Weekly breakdown of net exchange reserves, regulated ETP inflows, and on-chain stablecoin settlement volumes across major venues.',
    content:
      'Exchange BTC and ETH reserves moved to multi-year lows this week while dollar-pegged stablecoin settlement throughput expanded across Layer-1 and Layer-2 rails.\n\nKey takeaways for market watchers:\n• Spot ETP net inflows outpaced new issuance for the fourth consecutive week.\n• Stablecoin velocity rose sharpest during US and APAC market overlap hours.\n• Derivatives funding rates stayed balanced, signaling spot-led accumulation rather than excessive leverage.',
    imageUrl: createEditorialSvgCover(
      'MARKET BRIEF',
      'Spot Flows & Liquidity',
      '#34d399',
    ),
    externalUrl: 'https://www.coingecko.com/en/global-charts',
    externalLinkLabel: 'Explore Global Market Charts',
    eventDate: '2026-11-25',
    status: 'published',
    createdAt: '2026-11-22T14:15:00.000Z',
    updatedAt: '2026-11-25T16:40:00.000Z',
    publishedAt: '2026-11-25T16:40:00.000Z',
  },
  {
    id: 'post-rwa-treasury-research',
    title: 'Tokenized Real-World Assets: Settlement & Proof-of-Reserve Audit Standards',
    category: 'Research',
    summary:
      'Deep-dive member note on cryptographic attestations, T+0 settlement rails, and cross-jurisdiction disclosure trends.',
    content:
      'On-chain money market instruments and tokenized sovereign debt continue to draw treasury teams seeking programmable settlement and continuous auditability.\n\nResearch checkpoints:\n• Real-time oracle attestations are replacing monthly PDF reserve statements.\n• Permissioned liquidity pools are increasingly bridged with audited DeFi collateral markets.\n• Watch upcoming regulatory sandbox publications across Singapore, Zurich, and London.',
    imageUrl: createEditorialSvgCover(
      'RESEARCH NOTE',
      'Tokenized RWA Standards',
      '#38bdf8',
    ),
    externalUrl: 'https://bitcoin.org/en/',
    externalLinkLabel: 'Read Foundational Architecture Docs',
    eventDate: '2026-12-03',
    status: 'published',
    createdAt: '2026-11-23T08:00:00.000Z',
    updatedAt: '2026-11-25T18:00:00.000Z',
    publishedAt: '2026-11-25T18:00:00.000Z',
  },
  {
    id: 'post-admin-draft-2027-calendar',
    title: 'Draft: Q1 2027 Protocol Upgrade & Token Unlock Watchlist',
    category: 'Event',
    summary:
      'Internal editorial draft compiling confirmed mainnet hard forks and governance votes before final verification.',
    content:
      'Pending verification with core developer release notes before publishing to Premium Demo members.',
    imageUrl: createEditorialSvgCover(
      'ADMIN DRAFT',
      'Q1 Protocol Watchlist',
      '#f59e0b',
    ),
    externalUrl: '',
    externalLinkLabel: '',
    eventDate: '2027-01-15',
    status: 'draft',
    createdAt: '2026-11-26T06:00:00.000Z',
    updatedAt: '2026-11-26T06:00:00.000Z',
    publishedAt: null,
  },
];
