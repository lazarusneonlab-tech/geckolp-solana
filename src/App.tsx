import { useState, useEffect, useMemo, useCallback } from 'react';
import { ExternalLink, Layers, Percent, Clock, ShieldAlert } from 'lucide-react';
import {
  fetchTrendingSolanaPools,
  searchSolanaPools,
  fetchPoolOhlcv,
  fetchCoingeckoSpotPrices,
  fetchSplMintInfo,
  loadApiSettings,
  saveApiSettings,
  type ApiSettings,
  type SolanaPool,
  type CoingeckoSpotPrice,
  type SplMintOnChainInfo,
} from './lib/api';
import {
  estimateFeeApr,
  computeOhlcvVolatility,
  buildScenarioTable,
  buildPayoffCurve,
  assessPoolRisk,
  type AmmMode,
  type OhlcvCandle,
} from './lib/lpMath';
import { formatUsd, formatPrice, formatPct, formatDays, shortAddress } from './lib/format';
import { Header } from './components/Header';
import { PoolBrowser } from './components/PoolBrowser';
import { PositionPlanner } from './components/PositionPlanner';
import { PayoffChart } from './components/PayoffChart';
import { ScenarioTable } from './components/ScenarioTable';
import { RiskControlsCard } from './components/RiskControlsCard';
import { OhlcvSparkline } from './components/OhlcvSparkline';
import { SettingsModal } from './components/SettingsModal';
import { Footer } from './components/Footer';

export default function App() {
  const [apiSettings, setApiSettings] = useState<ApiSettings>(() => loadApiSettings());
  const [showSettings, setShowSettings] = useState(false);

  // Pool list state
  const [pools, setPools] = useState<SolanaPool[]>([]);
  const [activeQuery, setActiveQuery] = useState('');
  const [poolsLoading, setPoolsLoading] = useState(true);
  const [poolsError, setPoolsError] = useState<string | null>(null);
  const [selectedPool, setSelectedPool] = useState<SolanaPool | null>(null);

  // Per-pool live analytics state
  const [ohlcv, setOhlcv] = useState<OhlcvCandle[]>([]);
  const [ohlcvLoading, setOhlcvLoading] = useState(false);
  const [baseMintInfo, setBaseMintInfo] = useState<SplMintOnChainInfo | null>(null);
  const [quoteMintInfo, setQuoteMintInfo] = useState<SplMintOnChainInfo | null>(null);
  const [mintLoading, setMintLoading] = useState(false);
  const [mintError, setMintError] = useState<string | null>(null);
  const [spotPrices, setSpotPrices] = useState<Record<string, CoingeckoSpotPrice>>({});

  // Position Planner parameters
  const [depositUsd, setDepositUsd] = useState(10_000);
  const [mode, setMode] = useState<AmmMode>('clmm');
  const [feeTierBps, setFeeTierBps] = useState(25);
  const [horizonDays, setHorizonDays] = useState(30);
  const [lowerPrice, setLowerPrice] = useState(80);
  const [upperPrice, setUpperPrice] = useState(125);

  const loadPools = useCallback(async (query: string) => {
    setPoolsLoading(true);
    setPoolsError(null);
    try {
      const list = query.trim() ? await searchSolanaPools(query) : await fetchTrendingSolanaPools();
      setPools(list);
      setSelectedPool((prev) => {
        if (prev && list.some((p) => p.address === prev.address)) return prev;
        // Prefer a healthy pool with meaningful TVL when selecting default
        const deepPool = list.find((p) => p.liquidityUsd >= 100_000 && p.baseTokenPriceUsd > 0);
        return deepPool ?? list[0] ?? null;
      });
    } catch (err) {
      setPoolsError(err instanceof Error ? err.message : 'Failed to load Solana pools');
    } finally {
      setPoolsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPools('');
  }, [loadPools]);

  // Fetch CoinGecko SOL spot benchmark + selected pool's base/quote CoinGecko IDs
  useEffect(() => {
    const ids = ['solana'];
    if (selectedPool?.baseToken.coingeckoCoinId) ids.push(selectedPool.baseToken.coingeckoCoinId);
    if (selectedPool?.quoteToken.coingeckoCoinId) ids.push(selectedPool.quoteToken.coingeckoCoinId);

    let cancelled = false;
    fetchCoingeckoSpotPrices(ids, apiSettings)
      .then((res) => {
        if (!cancelled) setSpotPrices((prev) => ({ ...prev, ...res }));
      })
      .catch(() => {
        // Non-blocking: GeckoTerminal prices remain primary if CoinGecko public rate-limits
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPool?.baseToken.coingeckoCoinId, selectedPool?.quoteToken.coingeckoCoinId, apiSettings]);

  // Reset fee tier & default range when selected pool changes, and fetch OHLCV + SPL mint accounts
  useEffect(() => {
    if (!selectedPool) return;
    let cancelled = false;

    const spot = selectedPool.baseTokenPriceUsd > 0 ? selectedPool.baseTokenPriceUsd : 1;
    setFeeTierBps(selectedPool.inferredFeeBps);
    setMode(selectedPool.isClmmLikely ? 'clmm' : 'constant-product');
    setLowerPrice(spot * 0.78);
    setUpperPrice(spot * 1.28);

    // Fetch 30d OHLCV
    setOhlcvLoading(true);
    setOhlcv([]);
    fetchPoolOhlcv(selectedPool.address, 30)
      .then((candles) => {
        if (cancelled) return;
        setOhlcv(candles);
        if (candles.length >= 2) {
          const vol = computeOhlcvVolatility(candles, spot, horizonDays);
          setLowerPrice(vol.recommendations.balanced.lowerPrice);
          setUpperPrice(vol.recommendations.balanced.upperPrice);
        }
      })
      .catch(() => {
        if (!cancelled) setOhlcv([]);
      })
      .finally(() => {
        if (!cancelled) setOhlcvLoading(false);
      });

    // Fetch live Solana Mainnet SPL mint account info for Base & Quote
    setMintLoading(true);
    setMintError(null);
    setBaseMintInfo(null);
    setQuoteMintInfo(null);

    Promise.allSettled([
      fetchSplMintInfo(selectedPool.baseToken.address, apiSettings.solanaRpcUrl),
      fetchSplMintInfo(selectedPool.quoteToken.address, apiSettings.solanaRpcUrl),
    ])
      .then(([baseRes, quoteRes]) => {
        if (cancelled) return;
        if (baseRes.status === 'fulfilled') setBaseMintInfo(baseRes.value);
        if (quoteRes.status === 'fulfilled') setQuoteMintInfo(quoteRes.value);
        if (baseRes.status === 'rejected' && quoteRes.status === 'rejected') {
          setMintError('Unable to reach Solana RPC for mint verification');
        }
      })
      .finally(() => {
        if (!cancelled) setMintLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedPool?.address, apiSettings.solanaRpcUrl]);

  const entryPrice = selectedPool?.baseTokenPriceUsd && selectedPool.baseTokenPriceUsd > 0
    ? selectedPool.baseTokenPriceUsd
    : 1;

  const volatility = useMemo(
    () => computeOhlcvVolatility(ohlcv, entryPrice, horizonDays),
    [ohlcv, entryPrice, horizonDays]
  );

  const feeApr = useMemo(
    () =>
      estimateFeeApr({
        volume24hUsd: selectedPool?.volume24hUsd ?? 0,
        liquidityUsd: selectedPool?.liquidityUsd ?? 0,
        feeTierBps,
        mode,
        entryPrice,
        lowerPrice,
        upperPrice,
      }),
    [selectedPool?.volume24hUsd, selectedPool?.liquidityUsd, feeTierBps, mode, entryPrice, lowerPrice, upperPrice]
  );

  const scenarioRows = useMemo(
    () =>
      buildScenarioTable({
        depositUsd,
        entryPrice,
        mode,
        lowerPrice,
        upperPrice,
        horizonDays,
        feeApr,
      }),
    [depositUsd, entryPrice, mode, lowerPrice, upperPrice, horizonDays, feeApr]
  );

  const payoffPoints = useMemo(
    () =>
      buildPayoffCurve({
        depositUsd,
        entryPrice,
        mode,
        lowerPrice,
        upperPrice,
        horizonDays,
        feeApr,
      }),
    [depositUsd, entryPrice, mode, lowerPrice, upperPrice, horizonDays, feeApr]
  );

  const riskAssessment = useMemo(
    () =>
      assessPoolRisk({
        liquidityUsd: selectedPool?.liquidityUsd ?? 0,
        volume24hUsd: selectedPool?.volume24hUsd ?? 0,
        mode,
        entryPrice,
        lowerPrice,
        upperPrice,
        horizonDays,
        dailyVolatility: volatility.dailyVolatility,
        baseMintAuthority: baseMintInfo?.mintAuthority,
        baseFreezeAuthority: baseMintInfo?.freezeAuthority,
        quoteMintAuthority: quoteMintInfo?.mintAuthority,
        quoteFreezeAuthority: quoteMintInfo?.freezeAuthority,
        baseSymbol: selectedPool?.baseToken.symbol ?? 'BASE',
        quoteSymbol: selectedPool?.quoteToken.symbol ?? 'QUOTE',
      }),
    [
      selectedPool,
      mode,
      entryPrice,
      lowerPrice,
      upperPrice,
      horizonDays,
      volatility.dailyVolatility,
      baseMintInfo,
      quoteMintInfo,
    ]
  );

  const latestSlot = Math.max(baseMintInfo?.slot ?? 0, quoteMintInfo?.slot ?? 0) || null;
  const flatRow = scenarioRows.find((r) => r.movePct === 0);
  const up50Row = scenarioRows.find((r) => r.movePct === 0.5);
  const cgBaseSpot = selectedPool?.baseToken.coingeckoCoinId
    ? spotPrices[selectedPool.baseToken.coingeckoCoinId]
    : undefined;

  const handleSaveSettings = (next: ApiSettings) => {
    saveApiSettings(next);
    setApiSettings(next);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#070b12] text-slate-100">
      <Header
        solSpot={spotPrices['solana'] ?? null}
        latestSlot={latestSlot}
        apiSettings={apiSettings}
        onOpenSettings={() => setShowSettings(true)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left sidebar: Live Pool Browser */}
          <aside className="lg:col-span-4 xl:col-span-3">
            <PoolBrowser
              pools={pools}
              selectedPool={selectedPool}
              loading={poolsLoading}
              error={poolsError}
              activeQuery={activeQuery}
              onSearch={(q) => {
                setActiveQuery(q);
                void loadPools(q);
              }}
              onSelectPool={(pool) => setSelectedPool(pool)}
              onRefresh={() => void loadPools(activeQuery)}
            />
          </aside>

          {/* Main Workspace */}
          <div className="space-y-4 lg:col-span-8 xl:col-span-9">
            {/* Selected Pool Summary Banner */}
            {selectedPool && (
              <section className="rounded-xl border border-slate-800/90 bg-[#0d1320] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold tracking-tight text-white">
                        {selectedPool.baseToken.symbol} / {selectedPool.quoteToken.symbol}
                      </h2>
                      <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-200">
                        {selectedPool.dexName}
                      </span>
                      <a
                        href={`https://www.geckoterminal.com/solana/pools/${selectedPool.address}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono-num text-[11px] text-slate-400 hover:text-emerald-300"
                      >
                        {shortAddress(selectedPool.address, 6, 4)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {selectedPool.baseToken.name} paired with {selectedPool.quoteToken.name}
                      {cgBaseSpot && (
                        <span className="ml-2 text-emerald-400/90">
                          • CoinGecko Spot: {formatPrice(cgBaseSpot.usd)}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="font-mono-num text-xl font-bold text-white">
                      {formatPrice(selectedPool.baseTokenPriceUsd)}
                    </div>
                    <div
                      className={`font-mono-num text-xs font-medium ${
                        selectedPool.priceChange24hPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {selectedPool.priceChange24hPct >= 0 ? '+' : ''}
                      {selectedPool.priceChange24hPct.toFixed(2)}% (24h)
                    </div>
                  </div>
                </div>

                {/* KPI strip */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2.5">
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Layers className="h-3 w-3 text-cyan-400" />
                      <span>Pool TVL / 24h Vol</span>
                    </div>
                    <div className="font-mono-num mt-1 text-sm font-semibold text-white">
                      {formatUsd(selectedPool.liquidityUsd, true)}
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-400">
                      Vol: {formatUsd(selectedPool.volume24hUsd, true)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2.5">
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Percent className="h-3 w-3 text-emerald-400" />
                      <span>Est. Fee APR</span>
                    </div>
                    <div className="font-mono-num mt-1 text-sm font-semibold text-emerald-400">
                      {formatPct(feeApr.effectiveApr, 1, false)}
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-400">
                      {horizonDays}d flat: +{formatUsd(flatRow?.estimatedFeesUsd ?? 0)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2.5">
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3 text-amber-400" />
                      <span>Break-Even (+50% Move)</span>
                    </div>
                    <div className="font-mono-num mt-1 text-sm font-semibold text-slate-100">
                      {formatDays(up50Row?.breakEvenDays ?? null)}
                    </div>
                    <div className="font-mono-num text-[11px] text-rose-400">
                      IL @ +50%: {formatPct(up50Row?.ilPct ?? 0, 2, false)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800/80 bg-slate-950/70 p-2.5">
                    <div className="flex items-center gap-1 text-[11px] text-slate-400">
                      <ShieldAlert className="h-3 w-3 text-rose-400" />
                      <span>Risk Tier</span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-white">
                      {riskAssessment.tier}{' '}
                      <span className="font-mono-num text-xs text-slate-400">
                        ({riskAssessment.score}/100)
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {mode === 'clmm' ? `${feeApr.capitalEfficiency.toFixed(1)}x CLMM` : 'Full-Range v2'}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Position Planner Controls */}
            <PositionPlanner
              baseSymbol={selectedPool?.baseToken.symbol ?? 'BASE'}
              quoteSymbol={selectedPool?.quoteToken.symbol ?? 'QUOTE'}
              entryPrice={entryPrice}
              depositUsd={depositUsd}
              mode={mode}
              feeTierBps={feeTierBps}
              horizonDays={horizonDays}
              lowerPrice={lowerPrice}
              upperPrice={upperPrice}
              feeApr={feeApr}
              volatility={volatility}
              onChangeDeposit={setDepositUsd}
              onChangeMode={setMode}
              onChangeFeeTierBps={setFeeTierBps}
              onChangeHorizonDays={setHorizonDays}
              onChangeRange={(lo, hi) => {
                setLowerPrice(lo);
                setUpperPrice(hi);
              }}
            />

            {/* Interactive SVG Payoff Chart */}
            <PayoffChart
              points={payoffPoints}
              entryPrice={entryPrice}
              lowerPrice={lowerPrice}
              upperPrice={upperPrice}
              mode={mode}
              horizonDays={horizonDays}
              baseSymbol={selectedPool?.baseToken.symbol ?? 'BASE'}
            />

            {/* Net PnL Scenario Table */}
            <ScenarioTable
              rows={scenarioRows}
              horizonDays={horizonDays}
              baseSymbol={selectedPool?.baseToken.symbol ?? 'BASE'}
            />

            {/* Volatility & Risk Controls Row */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <OhlcvSparkline
                candles={ohlcv}
                volatility={volatility}
                loading={ohlcvLoading}
                lowerPrice={lowerPrice}
                upperPrice={upperPrice}
                showClmmBounds={mode === 'clmm'}
              />

              <RiskControlsCard
                assessment={riskAssessment}
                baseSymbol={selectedPool?.baseToken.symbol ?? 'BASE'}
                quoteSymbol={selectedPool?.quoteToken.symbol ?? 'QUOTE'}
                baseMintInfo={baseMintInfo}
                quoteMintInfo={quoteMintInfo}
                mintLoading={mintLoading}
                mintError={mintError}
              />
            </div>
          </div>
        </div>
      </main>

      <Footer />

      {showSettings && (
        <SettingsModal
          settings={apiSettings}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
