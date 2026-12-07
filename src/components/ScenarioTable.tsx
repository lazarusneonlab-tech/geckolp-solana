import { Table2, ExternalLink } from 'lucide-react';
import type { ScenarioRow } from '../lib/lpMath';
import { formatUsd, formatPrice, formatPct, formatDays } from '../lib/format';

interface ScenarioTableProps {
  rows: ScenarioRow[];
  horizonDays: number;
  baseSymbol: string;
}

export function ScenarioTable({ rows, horizonDays, baseSymbol }: ScenarioTableProps) {
  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0d1320] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Table2 className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-white">
            Net PnL &amp; Break-Even Scenario Matrix ({horizonDays}d Horizon)
          </h2>
        </div>
        <span className="text-[11px] text-slate-400">
          Break-even = days of in-range fee yield to offset IL
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
              <th className="py-2 pr-3">{baseSymbol} Move</th>
              <th className="px-2 py-2 text-right">Target Price</th>
              <th className="px-2 py-2 text-right">HODL Value</th>
              <th className="px-2 py-2 text-right">LP (No Fees)</th>
              <th className="px-2 py-2 text-right">IL %</th>
              <th className="px-2 py-2 text-right">Est. Fees</th>
              <th className="px-2 py-2 text-right">Net vs. HODL</th>
              <th className="px-2 py-2 text-right">Break-Even</th>
              <th className="py-2 pl-2 text-right">Range</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-mono-num">
            {rows.map((row) => {
              const isFlat = row.movePct === 0;
              const beatsHodl = row.netVsHodlUsd >= 0;
              return (
                <tr
                  key={row.movePct}
                  className={`transition hover:bg-slate-800/35 ${isFlat ? 'bg-slate-900/60' : ''}`}
                >
                  <td className="py-2.5 pr-3 font-sans font-semibold text-slate-100">
                    {row.label}
                  </td>
                  <td className="px-2 py-2.5 text-right text-slate-300">
                    {formatPrice(row.targetPrice)}
                  </td>
                  <td className="px-2 py-2.5 text-right text-slate-200">
                    {formatUsd(row.hodlValueUsd)}
                  </td>
                  <td className="px-2 py-2.5 text-right text-slate-300">
                    {formatUsd(row.lpValueNoFeesUsd)}
                  </td>
                  <td className="px-2 py-2.5 text-right text-rose-400">
                    {formatPct(row.ilPct, 2, false)}
                  </td>
                  <td className="px-2 py-2.5 text-right text-emerald-400">
                    +{formatUsd(row.estimatedFeesUsd)}
                  </td>
                  <td
                    className={`px-2 py-2.5 text-right font-semibold ${
                      beatsHodl ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {row.netVsHodlUsd >= 0 ? '+' : ''}
                    {formatUsd(row.netVsHodlUsd)}
                    <span className="ml-1 text-[10px] opacity-80">
                      ({formatPct(row.netVsHodlPct, 1)})
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-right text-slate-200">
                    {formatDays(row.breakEvenDays)}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-sans">
                    {row.inRange ? (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                        In Range
                      </span>
                    ) : (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                        {row.rangePosition === 'below' ? '100% Base' : '100% Quote'}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[10px] text-slate-500">
        <span>
          Volume &amp; pool reserve inputs sourced live from GeckoTerminal; fees scale linearly with in-range price path.
        </span>
        <span>
          Data:{' '}
          <a
            href="https://www.geckoterminal.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-emerald-400/90 hover:text-emerald-300"
          >
            GeckoTerminal
            <ExternalLink className="h-2.5 w-2.5" />
          </a>{' '}
          &amp;{' '}
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-emerald-400/90 hover:text-emerald-300"
          >
            CoinGecko API
            <ExternalLink className="h-2.5 w-2.5" />
          </a>
        </span>
      </div>
    </section>
  );
}
