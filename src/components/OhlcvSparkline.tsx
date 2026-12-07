import { Activity, ExternalLink } from 'lucide-react';
import type { OhlcvCandle, VolatilityMetrics } from '../lib/lpMath';
import { formatPrice, formatPct } from '../lib/format';

interface OhlcvSparklineProps {
  candles: OhlcvCandle[];
  volatility: VolatilityMetrics;
  loading: boolean;
  lowerPrice: number;
  upperPrice: number;
  showClmmBounds: boolean;
}

export function OhlcvSparkline({
  candles,
  volatility,
  loading,
  lowerPrice,
  upperPrice,
  showClmmBounds,
}: OhlcvSparklineProps) {
  const width = 420;
  const height = 110;
  const pad = { top: 10, right: 8, bottom: 14, left: 8 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const closes = candles.map((c) => c.close);
  const allVals = showClmmBounds ? [...closes, lowerPrice, upperPrice] : closes;
  const minVal = allVals.length ? Math.min(...allVals) * 0.97 : 0;
  const maxVal = allVals.length ? Math.max(...allVals) * 1.03 : 1;

  const x = (i: number) =>
    pad.left + (candles.length > 1 ? (i / (candles.length - 1)) * plotW : plotW / 2);
  const y = (v: number) =>
    pad.top + plotH - ((v - minVal) / (maxVal - minVal || 1)) * plotH;

  const linePath = candles
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(c.close).toFixed(1)}`)
    .join(' ');

  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0d1320] p-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-white">30d Realized Volatility (OHLCV)</h2>
        </div>
        <span className="font-mono-num text-[11px] text-slate-400">
          {candles.length}d candles
        </span>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2 text-xs">
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2">
          <div className="text-[10px] text-slate-500">Daily Std Dev (σ)</div>
          <div className="font-mono-num mt-0.5 font-semibold text-slate-100">
            {formatPct(volatility.dailyVolatility, 2, false)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2">
          <div className="text-[10px] text-slate-500">Annualized Vol</div>
          <div className="font-mono-num mt-0.5 font-semibold text-cyan-300">
            {formatPct(volatility.annualizedVolatility, 0, false)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2">
          <div className="text-[10px] text-slate-500">30d Low – High</div>
          <div className="font-mono-num mt-0.5 truncate text-[11px] font-medium text-slate-200">
            {formatPrice(volatility.minLow)} – {formatPrice(volatility.maxHigh)}
          </div>
        </div>
      </div>

      {loading && candles.length === 0 ? (
        <div className="h-[110px] animate-pulse rounded-lg bg-slate-800/40" />
      ) : candles.length >= 2 ? (
        <svg viewBox={`0 0 ${width} ${height}`} className="h-[110px] w-full rounded-lg bg-slate-950/60">
          {showClmmBounds && (
            <>
              <rect
                x={pad.left}
                y={Math.min(y(upperPrice), y(lowerPrice))}
                width={plotW}
                height={Math.abs(y(lowerPrice) - y(upperPrice))}
                fill="#06b6d4"
                fillOpacity={0.1}
              />
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(upperPrice)}
                y2={y(upperPrice)}
                stroke="#10b981"
                strokeOpacity={0.5}
                strokeDasharray="3 3"
              />
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(lowerPrice)}
                y2={y(lowerPrice)}
                stroke="#f43f5e"
                strokeOpacity={0.5}
                strokeDasharray="3 3"
              />
            </>
          )}
          <path d={linePath} fill="none" stroke="#38bdf8" strokeWidth={2} />
        </svg>
      ) : (
        <div className="flex h-[110px] items-center justify-center rounded-lg bg-slate-950/60 text-xs text-slate-500">
          New pool (&lt;2 daily candles) — using conservative 5%/day fallback σ
        </div>
      )}

      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
        <span>Log-return σ calibrates CLMM range presets</span>
        <a
          href="https://www.geckoterminal.com"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-medium text-emerald-400/90 hover:text-emerald-300"
        >
          GeckoTerminal OHLCV
          <ExternalLink className="h-2.5 w-2.5" />
        </a>
      </div>
    </section>
  );
}
