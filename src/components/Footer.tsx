import { ExternalLink } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-8 border-t border-slate-800/80 bg-[#070b12]">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 py-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:px-6">
        <div className="space-y-1">
          <p className="font-medium text-slate-300">
            GeckoLP — Math-Verified Solana LP Fee vs. Impermanent Loss Planner
          </p>
          <p className="text-[11px] text-slate-500">
            Analytical estimates only, not financial advice. Realized LP returns depend on future volume, TVL shifts, and rebalance execution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-1 font-medium text-emerald-400 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            Powered by CoinGecko API
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="https://www.geckoterminal.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-1 font-medium text-cyan-400 transition hover:border-cyan-500/40 hover:text-cyan-300"
          >
            DEX Data by GeckoTerminal
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </footer>
  );
}
