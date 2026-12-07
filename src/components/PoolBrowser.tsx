import { useState } from 'react';
import { Search, Flame, RefreshCw, ExternalLink } from 'lucide-react';
import type { SolanaPool } from '../lib/api';
import { formatUsd, formatPrice } from '../lib/format';

interface PoolBrowserProps {
  pools: SolanaPool[];
  selectedPool: SolanaPool | null;
  loading: boolean;
  error: string | null;
  activeQuery: string;
  onSearch: (query: string) => void;
  onSelectPool: (pool: SolanaPool) => void;
  onRefresh: () => void;
}

const QUICK_FILTERS = ['SOL', 'USDC', 'JUP', 'BONK', 'RAY', 'ORCA'];

export function PoolBrowser({
  pools,
  selectedPool,
  loading,
  error,
  activeQuery,
  onSearch,
  onSelectPool,
  onRefresh,
}: PoolBrowserProps) {
  const [inputValue, setInputValue] = useState(activeQuery);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(inputValue);
  };

  return (
    <section className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0d1320]">
      <div className="border-b border-slate-800/80 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              {activeQuery ? `Search: "${activeQuery}"` : 'Trending Solana Pools'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
            title="Refresh live pools"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Search SOL, BONK, JUP, or pool address..."
            className="w-full rounded-lg border border-slate-800 bg-slate-950/80 py-1.5 pl-8 pr-16 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-500/60"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded bg-emerald-600/90 px-2 py-0.5 text-[11px] font-medium text-white transition hover:bg-emerald-500"
          >
            Go
          </button>
        </form>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setInputValue('');
              onSearch('');
            }}
            className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
              activeQuery === ''
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200'
            }`}
          >
            Trending
          </button>
          {QUICK_FILTERS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                setInputValue(tag);
                onSearch(tag);
              }}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition ${
                activeQuery.toUpperCase() === tag
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="m-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="max-h-[420px] divide-y divide-slate-800/60 overflow-y-auto lg:max-h-[680px]">
        {loading && pools.length === 0 ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-800/40" />
            ))}
          </div>
        ) : pools.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No Solana pools matched your query. Try <span className="text-slate-200">SOL</span> or{' '}
            <span className="text-slate-200">USDC</span>.
          </div>
        ) : (
          pools.map((pool) => {
            const isSelected = selectedPool?.address === pool.address;
            const changePos = pool.priceChange24hPct >= 0;
            return (
              <button
                key={pool.id}
                type="button"
                onClick={() => onSelectPool(pool)}
                className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition ${
                  isSelected
                    ? 'bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/40'
                    : 'hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-slate-100">
                      {pool.baseToken.symbol}/{pool.quoteToken.symbol}
                    </span>
                    <span className="shrink-0 rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                      {pool.dexName}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-mono-num">TVL {formatUsd(pool.liquidityUsd, true)}</span>
                    <span className="text-slate-600">•</span>
                    <span className="font-mono-num">24h {formatUsd(pool.volume24hUsd, true)}</span>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="font-mono-num text-xs font-medium text-slate-100">
                    {formatPrice(pool.baseTokenPriceUsd)}
                  </div>
                  <div
                    className={`font-mono-num text-[11px] font-medium ${
                      changePos ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {changePos ? '+' : ''}
                    {pool.priceChange24hPct.toFixed(1)}%
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-800/80 px-3.5 py-2 text-[10px] text-slate-500">
        <span>Live DEX pool data via</span>
        <a
          href="https://www.geckoterminal.com"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-emerald-400/90 hover:text-emerald-300"
        >
          GeckoTerminal
          <ExternalLink className="h-2.5 w-2.5" />
        </a>
      </div>
    </section>
  );
}
