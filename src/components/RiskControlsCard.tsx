import { ShieldAlert, ShieldCheck, AlertTriangle, CheckCircle2, Cpu } from 'lucide-react';
import type { RiskAssessment } from '../lib/lpMath';
import type { SplMintOnChainInfo } from '../lib/api';
import { shortAddress } from '../lib/format';

interface RiskControlsCardProps {
  assessment: RiskAssessment;
  baseSymbol: string;
  quoteSymbol: string;
  baseMintInfo: SplMintOnChainInfo | null;
  quoteMintInfo: SplMintOnChainInfo | null;
  mintLoading: boolean;
  mintError: string | null;
}

export function RiskControlsCard({
  assessment,
  baseSymbol,
  quoteSymbol,
  baseMintInfo,
  quoteMintInfo,
  mintLoading,
  mintError,
}: RiskControlsCardProps) {
  const tierStyles =
    assessment.tier === 'High'
      ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
      : assessment.tier === 'Elevated'
        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
        : assessment.tier === 'Moderate'
          ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
          : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';

  const renderMintRow = (symbol: string, info: SplMintOnChainInfo | null) => (
    <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2.5 text-[11px]">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-100">{symbol}</span>
          {info && (
            <span className="font-mono-num text-[10px] text-slate-500">
              {shortAddress(info.address, 5, 5)}
            </span>
          )}
        </div>
        {info ? (
          <span className="font-mono-num text-[10px] text-cyan-300">
            Slot #{info.slot.toLocaleString('en-US')}
          </span>
        ) : (
          <span className="text-[10px] text-slate-500">{mintLoading ? 'Verifying RPC…' : 'Unavailable'}</span>
        )}
      </div>

      {info ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Decimals</span>
            <span className="font-mono-num text-slate-200">{info.decimals}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Supply</span>
            <span className="font-mono-num text-slate-200">{info.formattedSupply}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Mint Auth</span>
            {info.mintAuthority ? (
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
                Active
              </span>
            ) : (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                Revoked
              </span>
            )}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Freeze Auth</span>
            {info.freezeAuthority ? (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                Active
              </span>
            ) : (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                Revoked
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="h-8 animate-pulse rounded bg-slate-800/40" />
      )}
    </div>
  );

  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0d1320] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-white">Risk Controls &amp; On-Chain Audit</h2>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${tierStyles}`}>
          {assessment.tier} Risk ({assessment.score}/100)
        </span>
      </div>

      {/* Risk checks list */}
      <div className="space-y-2">
        {assessment.checks.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-2.5 rounded-lg border border-slate-800/70 bg-slate-950/50 p-2.5 text-xs"
          >
            {item.severity === 'danger' ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            ) : item.severity === 'warn' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <div className="min-w-0">
              <div className="font-medium text-slate-100">{item.title}</div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{item.detail}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Live Solana Mainnet RPC SPL Mint Verification */}
      <div className="mt-3.5 border-t border-slate-800/80 pt-3">
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 font-medium text-cyan-300">
            <Cpu className="h-3.5 w-3.5" />
            Solana Mainnet RPC Mint Verification
          </span>
          <span className="flex items-center gap-1 text-[10px] text-slate-500">
            <ShieldCheck className="h-3 w-3 text-cyan-400" />
            getAccountInfo (jsonParsed)
          </span>
        </div>

        {mintError && (
          <div className="mb-2 rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
            RPC notice: {mintError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {renderMintRow(baseSymbol, baseMintInfo)}
          {renderMintRow(quoteSymbol, quoteMintInfo)}
        </div>
      </div>
    </section>
  );
}
