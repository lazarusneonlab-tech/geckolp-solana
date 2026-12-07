import { Sliders, Sparkles } from 'lucide-react';
import type { AmmMode, FeeAprResult, VolatilityMetrics } from '../lib/lpMath';
import { formatPrice, formatPct, formatUsd } from '../lib/format';

interface PositionPlannerProps {
  baseSymbol: string;
  quoteSymbol: string;
  entryPrice: number;
  depositUsd: number;
  mode: AmmMode;
  feeTierBps: number;
  horizonDays: number;
  lowerPrice: number;
  upperPrice: number;
  feeApr: FeeAprResult;
  volatility: VolatilityMetrics;
  onChangeDeposit: (v: number) => void;
  onChangeMode: (m: AmmMode) => void;
  onChangeFeeTierBps: (bps: number) => void;
  onChangeHorizonDays: (d: number) => void;
  onChangeRange: (lower: number, upper: number) => void;
}

const FEE_TIERS = [
  { bps: 1, label: '0.01%' },
  { bps: 5, label: '0.05%' },
  { bps: 25, label: '0.25%' },
  { bps: 30, label: '0.30%' },
  { bps: 100, label: '1.00%' },
];

const HORIZONS = [7, 14, 30, 90, 180];

export function PositionPlanner({
  baseSymbol,
  quoteSymbol,
  entryPrice,
  depositUsd,
  mode,
  feeTierBps,
  horizonDays,
  lowerPrice,
  upperPrice,
  feeApr,
  volatility,
  onChangeDeposit,
  onChangeMode,
  onChangeFeeTierBps,
  onChangeHorizonDays,
  onChangeRange,
}: PositionPlannerProps) {
  const lowerPct = entryPrice > 0 ? ((lowerPrice - entryPrice) / entryPrice) * 100 : -20;
  const upperPct = entryPrice > 0 ? ((upperPrice - entryPrice) / entryPrice) * 100 : 25;
  const dailyFeesEst = depositUsd * feeApr.dailyFeeRate;

  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0d1320] p-4">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-white">Position Parameters</h2>
        </div>

        <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onChangeMode('clmm')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              mode === 'clmm'
                ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            CLMM Range
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('constant-product')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              mode === 'constant-product'
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Constant Product (v2)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {/* Deposit */}
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">
            Deposit Size (USD)
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">
              $
            </span>
            <input
              type="number"
              min={100}
              step={500}
              value={depositUsd}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 0) onChangeDeposit(v);
              }}
              className="font-mono-num w-full rounded-lg border border-slate-800 bg-slate-950/80 py-1.5 pl-6 pr-2.5 text-xs text-slate-100 outline-none focus:border-cyan-500/60"
            />
          </div>
          <div className="mt-1.5 flex gap-1">
            {[1000, 5000, 10000, 50000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => onChangeDeposit(amt)}
                className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] transition ${
                  depositUsd === amt
                    ? 'bg-slate-700 text-white'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                ${amt >= 1000 ? `${amt / 1000}k` : amt}
              </button>
            ))}
          </div>
        </div>

        {/* Fee Tier */}
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">
            Pool Fee Tier ({(feeTierBps / 100).toFixed(2)}%)
          </label>
          <div className="grid grid-cols-5 gap-1">
            {FEE_TIERS.map((tier) => (
              <button
                key={tier.bps}
                type="button"
                onClick={() => onChangeFeeTierBps(tier.bps)}
                className={`rounded-lg border py-1.5 font-mono-num text-[11px] font-medium transition ${
                  feeTierBps === tier.bps
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {tier.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] text-slate-500">
            Est. daily fee yield:{' '}
            <span className="font-mono-num text-emerald-400">{formatUsd(dailyFeesEst)}/day</span>
          </p>
        </div>

        {/* Horizon */}
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">
            Holding Horizon ({horizonDays} days)
          </label>
          <div className="grid grid-cols-5 gap-1">
            {HORIZONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeHorizonDays(d)}
                className={`rounded-lg border py-1.5 font-mono-num text-[11px] font-medium transition ${
                  horizonDays === d
                    ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] text-slate-500">
            Full-range APR:{' '}
            <span className="font-mono-num text-slate-300">
              {formatPct(feeApr.fullRangeApr, 1, false)}
            </span>
          </p>
        </div>
      </div>

      {/* CLMM Range Controls */}
      {mode === 'clmm' && (
        <div className="mt-4 rounded-lg border border-cyan-500/20 bg-slate-950/60 p-3">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-cyan-200">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              <span>
                CLMM Active Range [{baseSymbol}/{quoteSymbol}] — Efficiency{' '}
                <span className="font-mono-num text-cyan-300">{feeApr.capitalEfficiency.toFixed(2)}x</span>
                {feeApr.capitalEfficiency > 12 && (
                  <span className="ml-1 text-[10px] text-amber-400">(APR capped at 12x)</span>
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-slate-500">30d Vol Presets:</span>
              {(['conservative', 'balanced', 'tight'] as const).map((key) => {
                const rec = volatility.recommendations[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onChangeRange(rec.lowerPrice, rec.upperPrice)}
                    className="rounded border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-200"
                    title={`Apply ${rec.label} based on ${(volatility.dailyVolatility * 100).toFixed(1)}% daily realized volatility`}
                  >
                    {rec.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Min Price (Pa)</span>
                <span className="font-mono-num text-rose-300">
                  {formatPrice(lowerPrice)} ({lowerPct >= 0 ? '+' : ''}
                  {lowerPct.toFixed(1)}%)
                </span>
              </div>
              <input
                type="range"
                min={-70}
                max={-2}
                step={1}
                value={Math.max(-70, Math.min(-2, Math.round(lowerPct)))}
                onChange={(e) => {
                  const pct = Number(e.target.value) / 100;
                  const nextLower = Math.max(entryPrice * (1 + pct), entryPrice * 0.05);
                  if (nextLower < upperPrice) onChangeRange(nextLower, upperPrice);
                }}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-cyan-400"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Max Price (Pb)</span>
                <span className="font-mono-num text-emerald-300">
                  {formatPrice(upperPrice)} (+{upperPct.toFixed(1)}%)
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={200}
                step={1}
                value={Math.max(2, Math.min(200, Math.round(upperPct)))}
                onChange={(e) => {
                  const pct = Number(e.target.value) / 100;
                  const nextUpper = entryPrice * (1 + pct);
                  if (nextUpper > lowerPrice) onChangeRange(lowerPrice, nextUpper);
                }}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-emerald-400"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
