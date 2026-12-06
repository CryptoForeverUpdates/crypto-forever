/**
 * AboutSection — Public About page for Crypto Forever.
 *
 * Covers project identity, Agent ID integration, the Binance Agent ID Hackathon
 * campaign details, technical disclosures, and safety/privacy notices.
 *
 * All information is factual and verifiable. No endorsement from Binance is claimed.
 */

import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Code2,
  ExternalLink,
  GitBranch,
  Globe,
  Lock,
  Mail,
  Network,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { SocialLinks } from './SocialLinks';

const AGENT_ID_REGISTRY_ADDRESS = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F';
const BUSINESS_EMAIL = 'cryptoforeverupdates@gmail.com';
const GITHUB_URL = 'https://github.com/CryptoForeverUpdates/crypto-forever';
const WEBSITE_URL = 'https://crypto-forever.vercel.app';
const HACKATHON_ANNOUNCEMENT_URL =
  'https://www.binance.com/en/support/announcement/detail/95f5dbe0ea674a48a739b59e046648bf';

export function AboutSection() {
  return (
    <section aria-labelledby="about-heading" className="space-y-6">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0b1630] via-[#0a142a] to-[#071124] p-6 shadow-xl shadow-slate-950/50">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
          <Globe className="h-3.5 w-3.5" />
          Public Information · Open Project
        </div>
        <h1
          id="about-heading"
          className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
        >
          About Crypto Forever
        </h1>
        <p className="mt-1 text-sm font-medium text-slate-400 italic">
          Your Crypto World. One Destination.
        </p>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
          Crypto Forever is a cryptocurrency market and events platform built around
          verifiable on-chain identity, honest technical disclosures, and strict security
          boundaries. This page documents the project identity, how BNB Chain Agent ID is
          used, Binance Agent ID Hackathon campaign details, technical architecture, and
          user safety commitments.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* ── A. Project Identity ────────────────────────────────────────────── */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <Globe className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">Project Identity</h2>
          </div>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4 border-b border-slate-800 pb-2">
              <dt className="shrink-0 text-slate-400">Name</dt>
              <dd className="text-right font-semibold text-white">Crypto Forever</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-800 pb-2">
              <dt className="shrink-0 text-slate-400">Slogan</dt>
              <dd className="text-right text-white">Your Crypto World. One Destination.</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-800 pb-2">
              <dt className="shrink-0 text-slate-400">Website</dt>
              <dd className="text-right text-emerald-300">
                <a
                  href={WEBSITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-emerald-200"
                >
                  crypto-forever.vercel.app
                  <ExternalLink className="h-3 w-3" />
                </a>
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="shrink-0 text-slate-400">Public GitHub</dt>
              <dd className="text-right text-emerald-300">
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-emerald-200"
                >
                  CryptoForeverUpdates/crypto-forever
                  <ExternalLink className="h-3 w-3" />
                </a>
              </dd>
            </div>
          </dl>
          <p className="text-xs leading-relaxed text-slate-400">
            Crypto Forever unifies public cryptocurrency market tracking, a wallet-scoped
            personal watchlist, and curated Events &amp; News briefings for verified Agent ID
            members. All content is informational only and is not financial advice. No paid
            subscriptions, token sales, swaps, or yield products are offered.
          </p>
        </article>

        {/* ── B. Agent ID Information ─────────────────────────────────────────── */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">Agent ID Integration</h2>
          </div>
          <p className="text-sm leading-relaxed text-slate-300">
            <strong className="text-white">SPACE ID Agent ID</strong> is a non-transferable
            ERC-721 identity system on BNB Chain. Each Agent ID is verified read-only via{' '}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 text-xs text-emerald-300">
              balanceOf(address)
            </code>{' '}
            (a result greater than zero indicates the address holds an Agent ID) and{' '}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 text-xs text-emerald-300">
              handleOf(address)
            </code>{' '}
            after signing a gasless SIWE message.
          </p>
          <dl className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-[#071024] p-3 text-xs">
            <div>
              <dt className="text-slate-400">Network / Standard</dt>
              <dd className="font-semibold text-white">BNB Chain · ERC-721</dd>
            </div>
            <div>
              <dt className="text-slate-400">Name / Symbol</dt>
              <dd className="font-semibold text-white">SPACE ID Agent ID (AI)</dd>
            </div>
            <div>
              <dt className="text-slate-400">Transferability</dt>
              <dd className="font-semibold text-white">Non-transferable</dd>
            </div>
            <div>
              <dt className="text-slate-400">Verification Method</dt>
              <dd className="font-mono text-emerald-300">balanceOf(address) &gt; 0</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-slate-400">Registry Contract</dt>
              <dd className="break-all font-mono text-[11px] text-emerald-300">
                0x60b9262456de011f7d15a54cdd8c48baaa8b022f
              </dd>
            </div>
          </dl>
          <div className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <p className="font-bold uppercase tracking-wider text-amber-300">
              Scope &amp; Honest Disclosure
            </p>
            <p>
              Verifying an Agent ID is strictly a read-only{' '}
              <strong>identity check</strong> — never a payment verification or token transfer.
              Read-only verification alone does not satisfy all hackathon integration or
              on-chain interaction requirements.
            </p>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            Current implementation scope: read-only server-side Agent ID lookup during SIWE
            login with HttpOnly cookie enforcement and fail-closed RPC error handling.
          </p>
        </article>

        {/* ── C. Binance Agent ID Hackathon ───────────────────────────────────── */}
        <article className="rounded-2xl border border-cyan-500/30 bg-[#0b152d] p-5 space-y-3 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2.5 text-white">
            <Trophy className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-bold">Binance Agent ID Hackathon</h2>
            <a
              href={HACKATHON_ANNOUNCEMENT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
            >
              Official Announcement
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#071024] p-4">
            <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div className="space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Event Name
                </p>
                <p className="font-semibold text-white">Agent ID Hackathon</p>
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Organizers
                </p>
                <p className="text-white">Binance Wallet &amp; BNB Chain</p>
              </div>
            </div>
            <div className="border-t border-slate-800 pt-3">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                Official Schedule
              </p>
              <div className="space-y-1.5 text-sm">
                <div className="flex items-center gap-2">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span className="text-slate-300">
                    <span className="font-semibold text-white">Submission deadline:</span>{' '}
                    9 December 2026, 08:00 UTC
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span className="text-slate-300">
                    <span className="font-semibold text-white">Internal review period:</span>{' '}
                    9–17 December 2026
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="text-slate-300">
                    <span className="font-semibold text-white">Public review period:</span>{' '}
                    17–20 December 2026
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Official Eligibility &amp; Evaluation Criteria
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-300">
              <li>
                Participating dApps must build and deploy on BNB Chain, open-source their
                code, and genuinely integrate BNB Chain Agent ID functionality.
              </li>
              <li>
                Award tracks evaluate on-chain interaction volume from unique Agent ID
                addresses (including a 30 unique Agent ID on-chain address threshold for
                eligible participating contracts) as well as practical utility, creativity,
                and real-world application value judged during review.
              </li>
              <li>
                Authoritative rules, prize tracks, and submission requirements are set solely
                by the organizers in the{' '}
                <a
                  href={HACKATHON_ANNOUNCEMENT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-300 underline underline-offset-2 hover:text-cyan-200"
                >
                  official Binance announcement
                </a>
                .
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-700/60 bg-slate-900/50 p-3 text-xs text-slate-400">
            <strong className="text-slate-300">Non-Affiliation Notice:</strong> Crypto Forever
            is an independent project preparing for the Agent ID Hackathon. Crypto Forever
            does not claim Binance endorsement, sponsorship, partnership, or confirmed
            hackathon eligibility.
          </div>
        </article>

        {/* ── D. Technical Disclosures ─────────────────────────────────────────── */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <Code2 className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">Technical Disclosures</h2>
          </div>

          <div className="space-y-2 text-sm">
            <div className="space-y-2 rounded-xl border border-slate-800 bg-[#071024] p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Current Architecture
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-slate-400">Frontend</p>
                  <p className="font-semibold text-white">React 19 + Vite + TypeScript</p>
                </div>
                <div>
                  <p className="text-slate-400">Backend</p>
                  <p className="font-semibold text-white">Fastify + Node.js 22</p>
                </div>
                <div>
                  <p className="text-slate-400">Authentication</p>
                  <p className="font-semibold text-white">SIWE + Signed HttpOnly Cookies</p>
                </div>
                <div>
                  <p className="text-slate-400">Database</p>
                  <p className="font-semibold text-white">SQLite (node:sqlite)</p>
                </div>
                <div>
                  <p className="text-slate-400">Frontend Hosting</p>
                  <p className="font-semibold text-white">Vercel (Static SPA)</p>
                </div>
                <div>
                  <p className="text-slate-400">Backend Hosting</p>
                  <p className="font-semibold text-white">Render (Node Service)</p>
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-800 bg-[#071024] p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Smart Contract Status
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-300">
                  Crypto Forever Project Smart Contract
                </span>
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                  Not deployed
                </span>
              </div>
              <p className="text-xs text-slate-400">
                No Crypto Forever smart contract is deployed on BNB Smart Chain Mainnet
                (status: <strong className="text-slate-200">Not deployed</strong>; draft
                contract source exists locally in{' '}
                <code className="rounded bg-slate-900 px-1 text-[11px] text-slate-200">
                  contracts/
                </code>
                ).
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
                <span className="text-xs font-semibold text-slate-300">
                  External Agent ID HandleRegistry (Read-Only)
                </span>
                <a
                  href={`https://bscscan.com/address/${AGENT_ID_REGISTRY_ADDRESS}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300 hover:text-emerald-200"
                >
                  BscScan <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
              <p className="break-all font-mono text-[10px] text-slate-400">
                {AGENT_ID_REGISTRY_ADDRESS}
              </p>
              <p className="text-xs text-slate-400">
                This address belongs to the external official BNB Chain / SPACE ID Agent ID
                HandleRegistry contract queried in read-only mode — it is{' '}
                <strong className="text-slate-200">not</strong> a Crypto Forever smart
                contract.
              </p>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-slate-400">
              Feature Implementation Status
            </p>
            <div className="space-y-1">
              {[
                { label: 'Public cryptocurrency market tracker (CoinGecko / CoinPaprika)', status: 'Implemented' },
                { label: 'Gasless SIWE wallet authentication & HttpOnly sessions', status: 'Implemented' },
                { label: 'Server-side Agent ID eligibility check (fail-closed RPC)', status: 'Implemented' },
                { label: 'Events & News feed & Admin CRUD', status: 'Implemented' },
                { label: 'Wallet-scoped personal watchlist', status: 'Implemented' },
                { label: 'Admin Agent ID on-chain log scanner', status: 'Implemented' },
                { label: 'Crypto Forever Mainnet smart contract', status: 'Not deployed' },
                { label: '30 unique Agent ID on-chain contract interactions', status: 'Pending' },
                { label: 'Independent third-party security audit', status: 'Unavailable' },
              ].map(({ label, status }) => (
                <div key={label} className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">{label}</span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      status === 'Implemented'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : status === 'Pending'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-rose-300'
                    }`}
                  >
                    {status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </article>

        {/* ── E. Safety & Privacy ─────────────────────────────────────────────── */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <Lock className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">Safety &amp; Privacy</h2>
          </div>
          <ul className="list-disc space-y-2 pl-5 text-xs leading-relaxed text-slate-300">
            <li>
              <strong className="text-white">Never requests seed phrases or private keys.</strong>{' '}
              Sign-in uses gasless EIP-4361 (SIWE) message signing only.
            </li>
            <li>
              <strong className="text-white">Never collects wallet pairing codes.</strong>{' '}
              QR pairing flows and custodial key entry are not supported.
            </li>
            <li>
              <strong className="text-white">No wallet lookup by Agent ID name.</strong>{' '}
              Crypto Forever does not expose a search tool to resolve who owns a given Agent ID
              handle.
            </li>
            <li>
              Public blockchain data (wallet addresses and on-chain transaction logs) does not
              automatically reveal an individual&apos;s real-world identity.
            </li>
            <li>
              <strong className="text-white">No financial returns are promised.</strong>{' '}
              Crypto Forever does not offer investment advice, yield, airdrops, or financial
              guarantees.
            </li>
            <li>
              <strong className="text-white">Market data disclaimer:</strong> Prices, market
              caps, and percentage changes come from third-party public APIs (CoinGecko and
              CoinPaprika) and may be delayed, incomplete, or temporarily unavailable. Verify
              figures independently before making any decisions.
            </li>
            <li>
              This project has not undergone an independent third-party security audit.
            </li>
            <li>
              Admin Agent ID Activity counts verified on-chain logs only and never mixes
              off-chain website visits with blockchain transactions.
            </li>
          </ul>

          {/* BNB Chain Network */}
          <div className="rounded-xl border border-slate-800 bg-[#071024] p-3.5">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              BNB Chain Network
            </p>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="text-slate-400">Network</dt>
                <dd className="font-semibold text-white">BNB Smart Chain Mainnet</dd>
              </div>
              <div>
                <dt className="text-slate-400">Chain ID</dt>
                <dd className="font-mono font-semibold text-emerald-300">56 (0x38)</dd>
              </div>
              <div>
                <dt className="text-slate-400">Native Asset</dt>
                <dd className="font-semibold text-white">BNB</dd>
              </div>
              <div>
                <dt className="text-slate-400">Explorer</dt>
                <dd>
                  <a
                    href="https://bscscan.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline"
                  >
                    bscscan.com
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </dd>
              </div>
            </dl>
          </div>

          {/* Open Source & Contact */}
          <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#071024] p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <GitBranch className="h-4 w-4" />
              <span>Public GitHub Repository</span>
            </div>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-300 hover:text-emerald-200"
            >
              <BookOpen className="h-4 w-4" />
              CryptoForeverUpdates/crypto-forever
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div
            id="contact-section"
            className="space-y-2.5 rounded-xl border border-slate-800 bg-[#071024] p-4"
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <Mail className="h-4 w-4" />
              <span>Contact &amp; Business Collaboration</span>
            </div>
            <p className="text-xs text-slate-300">
              For business collaboration:{' '}
              <a
                href={`mailto:${BUSINESS_EMAIL}`}
                className="font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200"
              >
                {BUSINESS_EMAIL}
              </a>
            </p>
            <div className="pt-1">
              <SocialLinks />
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-slate-300">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>
              Authentication uses gasless EIP-4361 SIWE signatures with single-use nonces and
              HttpOnly signed session cookies.
            </span>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-slate-700/40 bg-slate-900/40 p-3 text-xs text-slate-400">
            <Network className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>
              Market data risk notice: Cryptocurrency prices are highly volatile. Data
              displayed is for informational purposes only and is not financial advice. Always
              conduct your own due diligence.
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}
