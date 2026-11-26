/**
 * TransparencySection — Public Project Transparency & Contact page.
 *
 * Presents honest, verifiable disclosures:
 *  - Project overview & Agent ID integration explanation
 *  - External HandleRegistry contract reference (without claiming custom deployment)
 *  - BNB Smart Chain network parameters
 *  - Open-source repository status
 *  - Security & privacy disclosures
 *  - Business collaboration contact (mailto:cryptoforeverupdates@gmail.com)
 */

import {
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Globe,
  Lock,
  Mail,
  Network,
  ShieldCheck,
} from 'lucide-react';
import { SocialLinks } from './SocialLinks';

const AGENT_ID_REGISTRY_ADDRESS = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F';
const BUSINESS_EMAIL = 'cryptoforeverupdates@gmail.com';

export function TransparencySection() {
  return (
    <section aria-labelledby="transparency-heading" className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0b1630] via-[#0a142a] to-[#071124] p-6 shadow-xl shadow-slate-950/50">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Public Transparency · Open Information
        </div>
        <h1
          id="transparency-heading"
          className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
        >
          Project Transparency &amp; Architecture
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
          Crypto Forever is built around verifiable identity, clear security boundaries, and
          honest disclosures. This page documents how Agent ID membership works, which
          external BNB Smart Chain contracts are queried, and how user privacy is protected.
        </p>
      </div>

      {/* Grid of disclosures */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Project Overview */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <Globe className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">Project Overview</h2>
          </div>
          <p className="text-sm leading-relaxed text-slate-300">
            Crypto Forever unifies live public cryptocurrency market tracking, a personal
            wallet-scoped Watchlist, curated Events &amp; News, and structured Research
            Briefings labeled with Fact / Estimate / Unknown uncertainty tags.
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            All content is informational only and is not financial advice. Crypto Forever
            does not offer paid subscriptions, token sales, swaps, yield products, or payouts.
          </p>
        </article>

        {/* Agent ID Integration */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">Agent ID Integration</h2>
          </div>
          <p className="text-sm leading-relaxed text-slate-300">
            After a user signs a gasless Sign-In with Ethereum (SIWE) message on BNB Smart
            Chain (Chain ID 56), the backend verifies ownership of a BNB Chain Agent ID via
            read-only <code className="rounded bg-slate-900 px-1.5 py-0.5 text-xs text-emerald-300">balanceOf</code> and{' '}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 text-xs text-emerald-300">handleOf</code>{' '}
            calls against the configured HandleRegistry contract.
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            Access decisions are enforced server-side on every protected request. If the RPC
            check fails, access fails closed rather than trusting client state.
          </p>
        </article>

        {/* Contract Information */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <Network className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">Contract Information</h2>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#071024] p-3.5 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-300">
                External Agent ID HandleRegistry (Read-Only)
              </span>
              <a
                href={`https://bscscan.com/address/${AGENT_ID_REGISTRY_ADDRESS}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:text-emerald-200"
              >
                View on BscScan
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="break-all font-mono text-[11px] text-slate-200">
              {AGENT_ID_REGISTRY_ADDRESS}
            </p>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            Transparency notice: Crypto Forever queries the external BNB Chain Agent ID
            HandleRegistry above and does not claim that any custom Crypto Forever smart
            contract is deployed or verified on Mainnet.
          </p>
        </article>

        {/* BNB Chain Network Information */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <Network className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">BNB Chain Network Information</h2>
          </div>
          <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-[#071024] p-3.5 text-xs">
            <div>
              <dt className="text-slate-400">Network</dt>
              <dd className="mt-0.5 font-semibold text-white">BNB Smart Chain Mainnet</dd>
            </div>
            <div>
              <dt className="text-slate-400">Chain ID</dt>
              <dd className="mt-0.5 font-mono font-semibold text-emerald-300">56 (0x38)</dd>
            </div>
            <div>
              <dt className="text-slate-400">Native Asset</dt>
              <dd className="mt-0.5 font-semibold text-white">BNB</dd>
            </div>
            <div>
              <dt className="text-slate-400">Explorer</dt>
              <dd className="mt-0.5">
                <a
                  href="https://bscscan.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:underline"
                >
                  bscscan.com
                  <ExternalLink className="h-3 w-3" />
                </a>
              </dd>
            </div>
          </dl>
        </article>

        {/* Security & Privacy Disclosures */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-3">
          <div className="flex items-center gap-2.5 text-white">
            <Lock className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold">Security &amp; Privacy Disclosures</h2>
          </div>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-300">
            <li>
              Authentication uses gasless EIP-4361 (SIWE) message signing with single-use
              nonces and HttpOnly signed session cookies.
            </li>
            <li>
              Crypto Forever never requests private keys, seed phrases, token approvals, or
              on-chain transactions to log in.
            </li>
            <li>
              On-chain Agent ID Activity metrics count verified blockchain logs only and are
              never mixed with off-chain website visits.
            </li>
            <li>
              This project has not undergone an independent third-party security audit.
            </li>
          </ul>
        </article>

        {/* Open-Source Repository & Contact */}
        <article className="rounded-2xl border border-slate-800/90 bg-[#0b152d] p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-white">
              <GitBranch className="h-5 w-5 text-emerald-400" />
              <h2 className="text-base font-bold">Open-Source Repository</h2>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Public repository link will be published here once the hackathon submission
              repository URL is finalized.
            </p>
          </div>

          <div
            id="contact-section"
            className="rounded-xl border border-slate-800 bg-[#071024] p-4 space-y-2.5"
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
        </article>
      </div>
    </section>
  );
}
