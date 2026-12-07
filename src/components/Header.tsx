import { Activity, Settings, ShieldCheck, ExternalLink } from 'lucide-react';
import type { ApiSettings, CoingeckoSpotPrice } from '../lib/api';
import { formatPrice, formatPct } from '../lib/format';

interface HeaderProps {
  solSpot: CoingeckoSpotPrice | null;
  latestSlot: number | null;
  apiSettings: ApiSettings;
  onOpenSettings: () => void;
}

export function Header({ solSpot, latestSlot, apiSettings, onOpenSettings }: HeaderProps) {
  const cgBadge =
    apiSettings.coingeckoApiKey && apiSettings.coingeckoTier === 'pro'
      ? 'CoinGecko Pro'
      : apiSettings.coingeckoApiKey && apiSettings.coingeckoTier === 'demo'
        ? 'CoinGecko Demo'
        : 'CoinGecko Public';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070b12]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-white">GeckoLP</h1>
              <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-cyan-300">
                Solana
              </span>
            </div>
            <p className="text-xs text-slate-400">
              LP Fee vs. Impermanent Loss Planner &amp; On-Chain Risk Analyzer
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {solSpot && (
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
              <span className="text-slate-400">SOL</span>
              <span className="font-mono-num font-medium text-slate-100">{formatPrice(solSpot.usd)}</span>
              {typeof solSpot.usd_24h_change === 'number' && (
                <span
                  className={`font-mono-num ${
                    solSpot.usd_24h_change >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatPct(solSpot.usd_24h_change / 100, 1)}
                </span>
              )}
            </div>
          )}

          {latestSlot !== null && latestSlot > 0 && (
            <div
              className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 sm:flex"
              title="Verified live via Solana Mainnet RPC (PublicNode)"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
              <span className="text-slate-400">Slot</span>
              <span className="font-mono-num text-cyan-300">{latestSlot.toLocaleString('en-US')}</span>
            </div>
          )}

          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-300 md:flex"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>{cgBadge}</span>
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
          >
            <Settings className="h-3.5 w-3.5 text-slate-400" />
            <span>API Key</span>
          </button>
        </div>
      </div>
    </header>
  );
}
