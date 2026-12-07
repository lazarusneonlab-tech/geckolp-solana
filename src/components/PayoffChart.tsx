import { useState, useMemo } from 'react';
import { TrendingUp, ExternalLink } from 'lucide-react';
import type { AmmMode, PayoffPoint } from '../lib/lpMath';
import { formatUsd, formatPrice, formatPct } from '../lib/format';

interface PayoffChartProps {
  points: PayoffPoint[];
  entryPrice: number;
  lowerPrice: number;
  upperPrice: number;
  mode: AmmMode;
  horizonDays: number;
  baseSymbol: string;
}

export function PayoffChart({
  points,
  entryPrice,
  lowerPrice,
  upperPrice,
  mode,
  horizonDays,
  baseSymbol,
}: PayoffChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 680;
  const height = 270;
  const pad = { top: 20, right: 20, bottom: 36, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const { minMove, maxMove, minY, maxY } = useMemo(() => {
    if (points.length === 0) {
      return { minMove: -0.65, maxMove: 1.5, minY: 0, maxY: 10000 };
    }
    const moves = points.map((p) => p.movePct);
    const vals = points.flatMap((p) => [p.hodlValueUsd, p.lpNoFeesUsd, p.lpWithFeesUsd]);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const margin = Math.max((hi - lo) * 0.08, 1);
    return {
      minMove: Math.min(...moves),
      maxMove: Math.max(...moves),
      minY: Math.max(0, lo - margin),
      maxY: hi + margin,
    };
  }, [points]);

  const xScale = (movePct: number) =>
    pad.left + ((movePct - minMove) / (maxMove - minMove || 1)) * plotW;

  const yScale = (val: number) =>
    pad.top + plotH - ((val - minY) / (maxY - minY || 1)) * plotH;

  const makePath = (accessor: (p: PayoffPoint) => number) =>
    points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.movePct).toFixed(1)} ${yScale(accessor(p)).toFixed(1)}`)
      .join(' ');

  const hodlPath = useMemo(() => makePath((p) => p.hodlValueUsd), [points, minMove, maxMove, minY, maxY]);
  const lpNoFeePath = useMemo(() => makePath((p) => p.lpNoFeesUsd), [points, minMove, maxMove, minY, maxY]);
  const lpWithFeePath = useMemo(() => makePath((p) => p.lpWithFeesUsd), [points, minMove, maxMove, minY, maxY]);

  const lowerMove = entryPrice > 0 ? (lowerPrice - entryPrice) / entryPrice : -0.2;
  const upperMove = entryPrice > 0 ? (upperPrice - entryPrice) / entryPrice : 0.25;
  const clampedRangeX1 = xScale(Math.max(minMove, Math.min(maxMove, lowerMove)));
  const clampedRangeX2 = xScale(Math.max(minMove, Math.min(maxMove, upperMove)));
  const zeroX = xScale(0);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + (maxY - minY) * t);
  const xTicks = [-0.5, -0.25, 0, 0.25, 0.5, 1.0, 1.5];

  const activePoint = hoverIdx !== null ? points[hoverIdx] : points.find((p) => Math.abs(p.movePct) < 0.03) ?? points[0];

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (points.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(pad.left, Math.min(width - pad.right, relX));
    const ratio = (clamped - pad.left) / plotW;
    const idx = Math.round(ratio * (points.length - 1));
    setHoverIdx(Math.max(0, Math.min(points.length - 1, idx)));
  };

  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0d1320] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">
              Payoff Curve: HODL vs. LP + {horizonDays}d Fees
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Hover across {baseSymbol} price moves to inspect exact portfolio value and fee buffer over IL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1.5 text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            LP + Fees
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="h-2 w-2 rounded-full bg-slate-400" />
            HODL
          </span>
          <span className="flex items-center gap-1.5 text-rose-300">
            <span className="h-2 w-2 rounded-full bg-rose-400" />
            LP (No Fees)
          </span>
          {mode === 'clmm' && (
            <span className="flex items-center gap-1.5 text-cyan-300">
              <span className="h-2 w-3 rounded-sm bg-cyan-500/25 ring-1 ring-cyan-400/50" />
              Active Range
            </span>
          )}
        </div>
      </div>

      {/* Interactive readout bar */}
      {activePoint && (
        <div className="mb-2.5 grid grid-cols-2 gap-2 rounded-lg border border-slate-800/80 bg-slate-950/70 px-3 py-2 text-[11px] sm:grid-cols-5">
          <div>
            <div className="text-slate-500">Price Move</div>
            <div className="font-mono-num font-semibold text-white">
              {formatPct(activePoint.movePct, 1)} ({formatPrice(activePoint.price)})
            </div>
          </div>
          <div>
            <div className="text-slate-500">HODL Value</div>
            <div className="font-mono-num font-medium text-slate-200">
              {formatUsd(activePoint.hodlValueUsd)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">LP + Fees</div>
            <div className="font-mono-num font-semibold text-emerald-400">
              {formatUsd(activePoint.lpWithFeesUsd)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Impermanent Loss</div>
            <div className="font-mono-num font-medium text-rose-400">
              {formatPct(activePoint.ilPct, 2, false)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Net vs. HODL</div>
            <div
              className={`font-mono-num font-semibold ${
                activePoint.lpWithFeesUsd - activePoint.hodlValueUsd >= 0
                  ? 'text-emerald-400'
                  : 'text-rose-400'
              }`}
            >
              {formatUsd(activePoint.lpWithFeesUsd - activePoint.hodlValueUsd)}
            </div>
          </div>
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[520px] select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          role="img"
          aria-label="Interactive LP vs HODL Payoff Chart"
        >
          {/* Horizontal grid lines */}
          {yTicks.map((tick, idx) => {
            const y = yScale(tick);
            return (
              <g key={idx}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={y}
                  y2={y}
                  stroke="#1e293b"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatUsd(tick, true)}
                </text>
              </g>
            );
          })}

          {/* CLMM Active Range Shaded Band */}
          {mode === 'clmm' && clampedRangeX2 > clampedRangeX1 && (
            <g>
              <rect
                x={clampedRangeX1}
                y={pad.top}
                width={clampedRangeX2 - clampedRangeX1}
                height={plotH}
                fill="#06b6d4"
                fillOpacity={0.09}
              />
              <line
                x1={clampedRangeX1}
                x2={clampedRangeX1}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="#06b6d4"
                strokeOpacity={0.45}
                strokeDasharray="4 3"
              />
              <line
                x1={clampedRangeX2}
                x2={clampedRangeX2}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="#06b6d4"
                strokeOpacity={0.45}
                strokeDasharray="4 3"
              />
            </g>
          )}

          {/* Current Spot Price Line (0% move) */}
          <line
            x1={zeroX}
            x2={zeroX}
            y1={pad.top}
            y2={pad.top + plotH}
            stroke="#475569"
            strokeDasharray="2 3"
            strokeWidth={1}
          />
          <text
            x={zeroX}
            y={pad.top - 6}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            Spot (0%)
          </text>

          {/* X-axis ticks */}
          {xTicks.map((mv) => {
            const x = xScale(mv);
            return (
              <text
                key={mv}
                x={x}
                y={height - 12}
                textAnchor="middle"
                fill="#64748b"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {mv > 0 ? `+${Math.round(mv * 100)}%` : `${Math.round(mv * 100)}%`}
              </text>
            );
          })}

          {/* Curves */}
          <path d={lpNoFeePath} fill="none" stroke="#f43f5e" strokeWidth={1.75} strokeDasharray="5 3" />
          <path d={hodlPath} fill="none" stroke="#94a3b8" strokeWidth={2} />
          <path d={lpWithFeePath} fill="none" stroke="#10b981" strokeWidth={2.5} />

          {/* Hover crosshair & dots */}
          {activePoint && hoverIdx !== null && (
            <g>
              <line
                x1={xScale(activePoint.movePct)}
                x2={xScale(activePoint.movePct)}
                y1={pad.top}
                y2={pad.top + plotH}
                stroke="#e2e8f0"
                strokeOpacity={0.35}
                strokeWidth={1}
              />
              <circle
                cx={xScale(activePoint.movePct)}
                cy={yScale(activePoint.hodlValueUsd)}
                r={3.5}
                fill="#94a3b8"
              />
              <circle
                cx={xScale(activePoint.movePct)}
                cy={yScale(activePoint.lpNoFeesUsd)}
                r={3.5}
                fill="#f43f5e"
              />
              <circle
                cx={xScale(activePoint.movePct)}
                cy={yScale(activePoint.lpWithFeesUsd)}
                r={4.5}
                fill="#10b981"
                stroke="#070b12"
                strokeWidth={1.5}
              />
            </g>
          )}
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[10px] text-slate-500">
        <span>
          Exact analytical {mode === 'clmm' ? 'CLMM [Pa, Pb]' : 'Constant-Product (x·y=k)'} payoff model.
        </span>
        <span>
          Market data powered by{' '}
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-emerald-400/90 hover:text-emerald-300"
          >
            CoinGecko API
            <ExternalLink className="h-2.5 w-2.5" />
          </a>{' '}
          &amp;{' '}
          <a
            href="https://www.geckoterminal.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-emerald-400/90 hover:text-emerald-300"
          >
            GeckoTerminal
            <ExternalLink className="h-2.5 w-2.5" />
          </a>
        </span>
      </div>
    </section>
  );
}
