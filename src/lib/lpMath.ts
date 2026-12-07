/**
 * GeckoLP — Exact Constant-Product (AMM v2) & Concentrated Liquidity (CLMM) Math Engine
 *
 * All formulas are deterministic, pure TypeScript, and verified in `lpMath.test.ts`.
 */

export type AmmMode = 'constant-product' | 'clmm';

export interface OhlcvCandle {
  timestamp: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ClmmPositionParams {
  depositUsd: number;
  entryPrice: number;
  targetPrice: number;
  lowerPrice: number;
  upperPrice: number;
}

export interface PositionEvaluation {
  hodlValueUsd: number;
  lpValueUsd: number;
  ilUsd: number; // lpValueUsd - hodlValueUsd (<= 0 for standard IL)
  ilPct: number; // decimal, e.g. -0.057191 for -5.72%
  initialBaseQty: number;
  initialQuoteQty: number;
  targetBaseQty: number;
  targetQuoteQty: number;
  inRange: boolean;
  rangePosition: 'below' | 'in-range' | 'above';
  capitalEfficiency: number; // >= 1.0
}

export interface FeeAprParams {
  volume24hUsd: number;
  liquidityUsd: number;
  feeTierBps: number; // e.g., 25 = 0.25%
  mode: AmmMode;
  lowerPrice?: number;
  upperPrice?: number;
  entryPrice?: number;
  inRangeShare?: number; // 0..1 expected fraction of time in range
}

export interface FeeAprResult {
  fullRangeApr: number; // decimal, e.g. 0.45 = 45%
  effectiveApr: number; // decimal after CLMM concentration & inRangeShare
  dailyFeeRate: number; // effectiveApr / 365
  capitalEfficiency: number;
  cappedMultiplier: number;
}

export interface VolatilityMetrics {
  sampleDays: number;
  dailyVolatility: number; // std dev of daily log returns
  annualizedVolatility: number; // dailyVolatility * sqrt(365)
  minLow: number;
  maxHigh: number;
  rangeSpanPct: number; // (maxHigh - minLow) / currentPrice
  recommendations: {
    conservative: { label: string; sigma: number; lowerPrice: number; upperPrice: number; widthPct: number };
    balanced: { label: string; sigma: number; lowerPrice: number; upperPrice: number; widthPct: number };
    tight: { label: string; sigma: number; lowerPrice: number; upperPrice: number; widthPct: number };
  };
}

export interface ScenarioRow {
  movePct: number; // e.g., -0.5, -0.25, 0, 0.25, 0.5, 1.0
  label: string;
  targetPrice: number;
  hodlValueUsd: number;
  lpValueNoFeesUsd: number;
  estimatedFeesUsd: number;
  lpValueWithFeesUsd: number;
  ilUsd: number;
  ilPct: number;
  netVsHodlUsd: number;
  netVsHodlPct: number;
  netVsDepositUsd: number;
  netVsDepositPct: number;
  breakEvenDays: number | null; // null if 0 daily fees, 0 if no IL
  inRange: boolean;
  rangePosition: 'below' | 'in-range' | 'above';
}

export interface PayoffPoint {
  movePct: number;
  price: number;
  hodlValueUsd: number;
  lpNoFeesUsd: number;
  lpWithFeesUsd: number;
  ilPct: number;
  inRange: boolean;
}

export interface RiskCheckItem {
  id: string;
  title: string;
  severity: 'ok' | 'warn' | 'danger';
  detail: string;
}

export interface RiskAssessment {
  score: number; // 0 (safest) to 100 (highest risk)
  tier: 'Low' | 'Moderate' | 'Elevated' | 'High';
  checks: RiskCheckItem[];
}

export const SCENARIO_MOVES: ReadonlyArray<number> = [-0.5, -0.25, 0, 0.25, 0.5, 1.0];

/**
 * Exact constant-product AMM (x * y = k) Impermanent Loss for a price ratio k = P1 / P0.
 * Formula: IL(k) = (2 * sqrt(k)) / (1 + k) - 1
 * For k = 2.0 (2x move), IL = -0.0571909584 (-5.72%).
 */
export function constantProductIL(priceRatio: number): number {
  if (!Number.isFinite(priceRatio) || priceRatio <= 0) {
    throw new Error('priceRatio must be a positive finite number');
  }
  return (2 * Math.sqrt(priceRatio)) / (1 + priceRatio) - 1;
}

/**
 * Capital efficiency multiplier for a concentrated liquidity range [Pa, Pb] relative to full range (0, ∞).
 * Standard Uniswap v3 / Raydium CLMM / Orca Whirlpool formula:
 *   E = 1 / (1 - (Pa / Pb)^(1/4))  (symmetric) or exact liquidity ratio at P0:
 *   L_clmm / L_full = 1 / (1 - sqrt(Pa / P0)) for quote side, generalized via:
 *   E(P0, Pa, Pb) = 2 * sqrt(P0) / ( (sqrt(P0) - sqrt(Pa)) + P0 * (1/sqrt(P0) - 1/sqrt(Pb)) )
 * When P0 = sqrt(Pa * Pb), this simplifies to 1 / (1 - (Pa/Pb)^(1/4)).
 */
export function clmmCapitalEfficiency(entryPrice: number, lowerPrice: number, upperPrice: number): number {
  if (entryPrice <= 0 || lowerPrice <= 0 || upperPrice <= lowerPrice) {
    return 1;
  }
  const sp = Math.sqrt(entryPrice);
  const sa = Math.sqrt(lowerPrice);
  const sb = Math.sqrt(upperPrice);

  if (entryPrice <= lowerPrice || entryPrice >= upperPrice) {
    // Out-of-range at entry: approximate efficiency by geometric midpoint
    const mid = Math.sqrt(lowerPrice * upperPrice);
    const sm = Math.sqrt(mid);
    const denom = 2 * sm - sa - mid / sb;
    return denom > 0 ? Math.max(1, (2 * sm) / denom) : 1;
  }

  // Value per unit liquidity L at entryPrice:
  // V_clmm(P0) / L = P0 * (1/sp - 1/sb) + (sp - sa) = 2*sp - sa - P0/sb
  // For full-range AMM (Pa -> 0, Pb -> ∞): V_full(P0) / L = 2*sp
  const denom = 2 * sp - sa - entryPrice / sb;
  if (denom <= 1e-12) return 100;
  return Math.max(1, (2 * sp) / denom);
}

/**
 * Evaluates a constant-product (full-range 50/50) LP position at targetPrice.
 */
export function constantProductPositionMetrics(
  depositUsd: number,
  entryPrice: number,
  targetPrice: number
): PositionEvaluation {
  if (depositUsd < 0 || entryPrice <= 0 || targetPrice <= 0) {
    throw new Error('depositUsd must be >= 0 and prices must be > 0');
  }
  const ratio = targetPrice / entryPrice;
  const initialBaseQty = (depositUsd * 0.5) / entryPrice;
  const initialQuoteQty = depositUsd * 0.5;
  const hodlValueUsd = initialBaseQty * targetPrice + initialQuoteQty;
  const ilPct = constantProductIL(ratio);
  const lpValueUsd = hodlValueUsd * (1 + ilPct);
  const targetBaseQty = (lpValueUsd * 0.5) / targetPrice;
  const targetQuoteQty = lpValueUsd * 0.5;

  return {
    hodlValueUsd,
    lpValueUsd,
    ilUsd: lpValueUsd - hodlValueUsd,
    ilPct,
    initialBaseQty,
    initialQuoteQty,
    targetBaseQty,
    targetQuoteQty,
    inRange: true,
    rangePosition: 'in-range',
    capitalEfficiency: 1,
  };
}

/**
 * Evaluates an exact Concentrated Liquidity (CLMM / Uniswap v3 / Raydium CLMM / Orca Whirlpool) position
 * over price range [lowerPrice, upperPrice].
 *
 * Uses exact virtual reserve equations:
 *   x(P) = L * (1/sqrt(P_clamped) - 1/sqrt(Pb))
 *   y(P) = L * (sqrt(P_clamped) - sqrt(Pa))
 *   where P_clamped = min(max(P, Pa), Pb)
 */
export function clmmPositionMetrics(params: ClmmPositionParams): PositionEvaluation {
  const { depositUsd, entryPrice, targetPrice, lowerPrice, upperPrice } = params;
  if (depositUsd < 0 || entryPrice <= 0 || targetPrice <= 0) {
    throw new Error('depositUsd must be >= 0 and prices must be > 0');
  }
  if (lowerPrice <= 0 || upperPrice <= lowerPrice) {
    throw new Error('lowerPrice must be > 0 and upperPrice must be > lowerPrice');
  }

  const sa = Math.sqrt(lowerPrice);
  const sb = Math.sqrt(upperPrice);

  const clampedEntry = Math.min(Math.max(entryPrice, lowerPrice), upperPrice);
  const sp0 = Math.sqrt(clampedEntry);

  // Token amounts per unit L at entryPrice
  const xPerL0 = 1 / sp0 - 1 / sb;
  const yPerL0 = sp0 - sa;
  const valuePerL0 = xPerL0 * entryPrice + yPerL0;

  const L = valuePerL0 > 0 ? depositUsd / valuePerL0 : 0;
  const initialBaseQty = L * xPerL0;
  const initialQuoteQty = L * yPerL0;

  const hodlValueUsd = initialBaseQty * targetPrice + initialQuoteQty;

  // Token amounts at targetPrice
  let rangePosition: 'below' | 'in-range' | 'above' = 'in-range';
  if (targetPrice <= lowerPrice) {
    rangePosition = 'below';
  } else if (targetPrice >= upperPrice) {
    rangePosition = 'above';
  }

  const clampedTarget = Math.min(Math.max(targetPrice, lowerPrice), upperPrice);
  const sp1 = Math.sqrt(clampedTarget);

  const targetBaseQty = L * (1 / sp1 - 1 / sb);
  const targetQuoteQty = L * (sp1 - sa);
  const lpValueUsd = targetBaseQty * targetPrice + targetQuoteQty;

  const ilUsd = lpValueUsd - hodlValueUsd;
  const ilPct = hodlValueUsd > 0 ? ilUsd / hodlValueUsd : 0;

  return {
    hodlValueUsd,
    lpValueUsd,
    ilUsd,
    ilPct,
    initialBaseQty,
    initialQuoteQty,
    targetBaseQty,
    targetQuoteQty,
    inRange: rangePosition === 'in-range',
    rangePosition,
    capitalEfficiency: clmmCapitalEfficiency(entryPrice, lowerPrice, upperPrice),
  };
}

/**
 * Estimates annualized Fee APR from 24h volume, pool TVL, and fee tier.
 * Base formula: (volume24hUsd * (feeTierBps / 10000) / liquidityUsd) * 365
 * In CLMM mode, applies a prudently capped capital efficiency multiplier (max 12x)
 * weighted by expected `inRangeShare` (defaults to 1.0 when caller doesn't discount).
 */
export function estimateFeeApr(params: FeeAprParams): FeeAprResult {
  const { volume24hUsd, liquidityUsd, feeTierBps, mode, lowerPrice, upperPrice, entryPrice } = params;
  const inRangeShare = params.inRangeShare ?? 1;

  if (liquidityUsd <= 0 || volume24hUsd <= 0 || feeTierBps <= 0) {
    return {
      fullRangeApr: 0,
      effectiveApr: 0,
      dailyFeeRate: 0,
      capitalEfficiency: 1,
      cappedMultiplier: 1,
    };
  }

  const feeRate = feeTierBps / 10_000;
  const fullRangeApr = ((volume24hUsd * feeRate) / liquidityUsd) * 365;

  let capitalEfficiency = 1;
  let cappedMultiplier = 1;
  if (mode === 'clmm' && lowerPrice && upperPrice && entryPrice && upperPrice > lowerPrice) {
    capitalEfficiency = clmmCapitalEfficiency(entryPrice, lowerPrice, upperPrice);
    // Cap effective fee multiplier at 12x to avoid unrealistic extrapolations on ultra-narrow ticks
    cappedMultiplier = Math.min(capitalEfficiency, 12);
  }

  const clampedInRange = Math.min(Math.max(inRangeShare, 0), 1);
  const effectiveApr = fullRangeApr * cappedMultiplier * clampedInRange;

  return {
    fullRangeApr,
    effectiveApr,
    dailyFeeRate: effectiveApr / 365,
    capitalEfficiency,
    cappedMultiplier,
  };
}

/**
 * Computes realized volatility (daily std dev of log returns & annualized vol)
 * from 30-day OHLCV candles and derives volatility-calibrated CLMM range presets.
 */
export function computeOhlcvVolatility(
  ohlcv: OhlcvCandle[],
  currentPrice: number,
  horizonDays: number = 30
): VolatilityMetrics {
  const valid = [...ohlcv]
    .filter((c) => Number.isFinite(c.close) && c.close > 0)
    .sort((a, b) => a.timestamp - b.timestamp);

  const safeHorizon = Math.max(1, horizonDays);

  if (valid.length < 2) {
    // Fallback conservative default if pool is brand new (< 2 daily candles)
    const fallbackDailyVol = 0.05;
    return buildVolatilityResult(valid.length, fallbackDailyVol, currentPrice, currentPrice * 0.85, currentPrice * 1.15, safeHorizon);
  }

  const logReturns: number[] = [];
  let minLow = Infinity;
  let maxHigh = -Infinity;

  for (let i = 0; i < valid.length; i++) {
    const c = valid[i];
    if (c.low > 0 && c.low < minLow) minLow = c.low;
    if (c.high > 0 && c.high > maxHigh) maxHigh = c.high;
    if (i > 0) {
      const prevClose = valid[i - 1].close;
      if (prevClose > 0 && c.close > 0) {
        logReturns.push(Math.log(c.close / prevClose));
      }
    }
  }

  const n = logReturns.length;
  const mean = logReturns.reduce((acc, r) => acc + r, 0) / n;
  const variance =
    n > 1
      ? logReturns.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (n - 1)
      : 0;
  const dailyVolatility = Math.max(0.002, Math.sqrt(variance));

  const refPrice = currentPrice > 0 ? currentPrice : valid[valid.length - 1].close;
  if (!Number.isFinite(minLow)) minLow = refPrice;
  if (!Number.isFinite(maxHigh)) maxHigh = refPrice;

  return buildVolatilityResult(valid.length, dailyVolatility, refPrice, minLow, maxHigh, safeHorizon);
}

function buildVolatilityResult(
  sampleDays: number,
  dailyVolatility: number,
  currentPrice: number,
  minLow: number,
  maxHigh: number,
  horizonDays: number
): VolatilityMetrics {
  const annualizedVolatility = dailyVolatility * Math.sqrt(365);
  const horizonSigma = dailyVolatility * Math.sqrt(horizonDays);

  const makeBand = (label: string, sigma: number) => {
    // Lognormal symmetric band: P * exp(-sigma * hSigma) to P * exp(+sigma * hSigma)
    // Clamped so lower is at least 10% of currentPrice and upper at most 4x currentPrice for UI usability
    const exponent = Math.min(Math.max(sigma * horizonSigma, 0.03), 1.4);
    const lowerPrice = currentPrice * Math.exp(-exponent);
    const upperPrice = currentPrice * Math.exp(exponent);
    const widthPct = (upperPrice - lowerPrice) / currentPrice;
    return { label, sigma, lowerPrice, upperPrice, widthPct };
  };

  return {
    sampleDays,
    dailyVolatility,
    annualizedVolatility,
    minLow,
    maxHigh,
    rangeSpanPct: currentPrice > 0 ? (maxHigh - minLow) / currentPrice : 0,
    recommendations: {
      conservative: makeBand('Conservative (±2.0σ)', 2.0),
      balanced: makeBand('Balanced (±1.25σ)', 1.25),
      tight: makeBand('Tight (±0.75σ)', 0.75),
    },
  };
}

export interface ScenarioTableParams {
  depositUsd: number;
  entryPrice: number;
  mode: AmmMode;
  lowerPrice: number;
  upperPrice: number;
  horizonDays: number;
  feeApr: FeeAprResult;
  moves?: ReadonlyArray<number>;
}

/**
 * Estimates fraction of the holding horizon that price spends inside [Pa, Pb]
 * assuming a linear price path from entryPrice to targetPrice.
 */
export function linearInRangeFraction(
  entryPrice: number,
  targetPrice: number,
  lowerPrice: number,
  upperPrice: number
): number {
  if (lowerPrice >= upperPrice) return 0;
  if (Math.abs(targetPrice - entryPrice) < 1e-12) {
    return entryPrice > lowerPrice && entryPrice < upperPrice ? 1 : 0;
  }
  const minP = Math.min(entryPrice, targetPrice);
  const maxP = Math.max(entryPrice, targetPrice);
  const overlapStart = Math.max(minP, lowerPrice);
  const overlapEnd = Math.min(maxP, upperPrice);
  if (overlapEnd <= overlapStart) return 0;
  return (overlapEnd - overlapStart) / (maxP - minP);
}

/**
 * Generates the Net PnL scenario table across price moves (-50%, -25%, 0%, +25%, +50%, +100%).
 */
export function buildScenarioTable(params: ScenarioTableParams): ScenarioRow[] {
  const {
    depositUsd,
    entryPrice,
    mode,
    lowerPrice,
    upperPrice,
    horizonDays,
    feeApr,
    moves = SCENARIO_MOVES,
  } = params;

  const dailyFeesFullInRange = depositUsd * feeApr.dailyFeeRate;

  return moves.map((movePct) => {
    const targetPrice = Math.max(entryPrice * (1 + movePct), entryPrice * 0.0001);
    const evalRes =
      mode === 'clmm'
        ? clmmPositionMetrics({ depositUsd, entryPrice, targetPrice, lowerPrice, upperPrice })
        : constantProductPositionMetrics(depositUsd, entryPrice, targetPrice);

    const pathInRangeFrac =
      mode === 'clmm'
        ? linearInRangeFraction(entryPrice, targetPrice, lowerPrice, upperPrice)
        : 1;

    const estimatedFeesUsd = dailyFeesFullInRange * horizonDays * pathInRangeFrac;
    const lpValueWithFeesUsd = evalRes.lpValueUsd + estimatedFeesUsd;
    const netVsHodlUsd = lpValueWithFeesUsd - evalRes.hodlValueUsd;
    const netVsHodlPct = evalRes.hodlValueUsd > 0 ? netVsHodlUsd / evalRes.hodlValueUsd : 0;
    const netVsDepositUsd = lpValueWithFeesUsd - depositUsd;
    const netVsDepositPct = depositUsd > 0 ? netVsDepositUsd / depositUsd : 0;

    // Break-even days: how many days of in-range fee accrual are needed to offset |IL USD|
    const ilLossUsd = Math.max(0, -evalRes.ilUsd);
    let breakEvenDays: number | null = null;
    if (ilLossUsd < 1e-6) {
      breakEvenDays = 0;
    } else if (dailyFeesFullInRange > 0) {
      breakEvenDays = ilLossUsd / dailyFeesFullInRange;
    }

    const label = movePct === 0 ? '0% (Flat)' : `${movePct > 0 ? '+' : ''}${Math.round(movePct * 100)}%`;

    return {
      movePct,
      label,
      targetPrice,
      hodlValueUsd: evalRes.hodlValueUsd,
      lpValueNoFeesUsd: evalRes.lpValueUsd,
      estimatedFeesUsd,
      lpValueWithFeesUsd,
      ilUsd: evalRes.ilUsd,
      ilPct: evalRes.ilPct,
      netVsHodlUsd,
      netVsHodlPct,
      netVsDepositUsd,
      netVsDepositPct,
      breakEvenDays,
      inRange: evalRes.inRange,
      rangePosition: evalRes.rangePosition,
    };
  });
}

/**
 * Builds smooth payoff curve points from -65% to +150% for the interactive SVG Payoff Chart.
 */
export function buildPayoffCurve(params: ScenarioTableParams, steps: number = 64): PayoffPoint[] {
  const { depositUsd, entryPrice, mode, lowerPrice, upperPrice, horizonDays, feeApr } = params;
  const minMove = -0.65;
  const maxMove = 1.5;
  const dailyFees = depositUsd * feeApr.dailyFeeRate;
  const points: PayoffPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const movePct = minMove + ((maxMove - minMove) * i) / steps;
    const price = Math.max(entryPrice * (1 + movePct), entryPrice * 0.001);
    const evalRes =
      mode === 'clmm'
        ? clmmPositionMetrics({ depositUsd, entryPrice, targetPrice: price, lowerPrice, upperPrice })
        : constantProductPositionMetrics(depositUsd, entryPrice, price);

    const pathInRangeFrac =
      mode === 'clmm' ? linearInRangeFraction(entryPrice, price, lowerPrice, upperPrice) : 1;
    const fees = dailyFees * horizonDays * pathInRangeFrac;

    points.push({
      movePct,
      price,
      hodlValueUsd: evalRes.hodlValueUsd,
      lpNoFeesUsd: evalRes.lpValueUsd,
      lpWithFeesUsd: evalRes.lpValueUsd + fees,
      ilPct: evalRes.ilPct,
      inRange: evalRes.inRange,
    });
  }

  return points;
}

export interface RiskInput {
  liquidityUsd: number;
  volume24hUsd: number;
  mode: AmmMode;
  entryPrice: number;
  lowerPrice: number;
  upperPrice: number;
  horizonDays: number;
  dailyVolatility: number;
  baseMintAuthority: string | null | undefined;
  baseFreezeAuthority: string | null | undefined;
  quoteMintAuthority: string | null | undefined;
  quoteFreezeAuthority: string | null | undefined;
  baseSymbol: string;
  quoteSymbol: string;
}

/**
 * Evaluates structural, market, and on-chain SPL token risks for the Risk Controls card.
 */
export function assessPoolRisk(input: RiskInput): RiskAssessment {
  const checks: RiskCheckItem[] = [];
  let score = 10; // baseline DeFi smart-contract risk

  // 1. Pool Depth / Liquidity
  if (input.liquidityUsd < 50_000) {
    score += 35;
    checks.push({
      id: 'depth',
      title: 'Critical Pool Depth (< $50K TVL)',
      severity: 'danger',
      detail: 'Thin liquidity amplifies slippage, MEV sandwich risk, and sudden TVL exits.',
    });
  } else if (input.liquidityUsd < 250_000) {
    score += 20;
    checks.push({
      id: 'depth',
      title: 'Shallow Pool Depth (< $250K TVL)',
      severity: 'warn',
      detail: 'Moderate liquidity; large single-swap price impact can push CLMM positions out of range.',
    });
  } else {
    checks.push({
      id: 'depth',
      title: 'Healthy Pool Depth',
      severity: 'ok',
      detail: `Pool holds deep liquidity supporting more stable fee capture.`,
    });
  }

  // 2. On-chain Mint & Freeze Authority (Base & Quote)
  const activeAuthorities: string[] = [];
  if (input.baseMintAuthority) activeAuthorities.push(`${input.baseSymbol} Mint Authority`);
  if (input.baseFreezeAuthority) activeAuthorities.push(`${input.baseSymbol} Freeze Authority`);
  if (input.quoteMintAuthority) activeAuthorities.push(`${input.quoteSymbol} Mint Authority`);
  if (input.quoteFreezeAuthority) activeAuthorities.push(`${input.quoteSymbol} Freeze Authority`);

  if (activeAuthorities.length > 0) {
    // Note: USDC/USDT have regulated mint/freeze authorities, while meme/long-tail tokens having them is higher risk
    const onlyStable = activeAuthorities.every((a) => /^(USDC|USDT|PYUSD|USDS)\b/i.test(a));
    score += onlyStable ? 8 : 25;
    checks.push({
      id: 'authorities',
      title: onlyStable ? 'Regulated Stablecoin Authority Active' : 'Active SPL Token Authority Detected',
      severity: onlyStable ? 'warn' : 'danger',
      detail: `${activeAuthorities.join(', ')} active on-chain. Verify issuer trust before deploying capital.`,
    });
  } else {
    checks.push({
      id: 'authorities',
      title: 'Mint & Freeze Authorities Revoked',
      severity: 'ok',
      detail: 'Neither base nor quote token has an active SPL mint or freeze authority on Solana mainnet.',
    });
  }

  // 3. CLMM Out-of-Range & Volatility Width Alert
  if (input.mode === 'clmm') {
    const outOfRangeNow = input.entryPrice <= input.lowerPrice || input.entryPrice >= input.upperPrice;
    const expectedMove1Sigma = input.dailyVolatility * Math.sqrt(Math.max(1, input.horizonDays));
    const lowerDist = (input.entryPrice - input.lowerPrice) / input.entryPrice;
    const upperDist = (input.upperPrice - input.entryPrice) / input.entryPrice;
    const minSideDist = Math.min(lowerDist, upperDist);

    if (outOfRangeNow) {
      score += 30;
      checks.push({
        id: 'range',
        title: 'Position Currently Out of Range',
        severity: 'danger',
        detail: 'Spot price is outside [Pa, Pb]. Position earns 0% trading fees until price re-enters range.',
      });
    } else if (minSideDist < expectedMove1Sigma * 0.75) {
      score += 18;
      checks.push({
        id: 'range',
        title: 'Tight CLMM Range vs. Realized Volatility',
        severity: 'warn',
        detail: `Nearest bound (${(minSideDist * 100).toFixed(1)}%) is narrower than 0.75σ (${(expectedMove1Sigma * 75).toFixed(1)}%) over ${input.horizonDays}d. High rebalance risk.`,
      });
    } else {
      checks.push({
        id: 'range',
        title: 'Volatility-Aligned CLMM Range',
        severity: 'ok',
        detail: `Range bounds cover >0.75σ of realized ${input.horizonDays}d price dispersion.`,
      });
    }
  } else {
    checks.push({
      id: 'range',
      title: 'Full-Range Constant Product (Always In-Range)',
      severity: 'ok',
      detail: 'Earns fees across all prices with lower capital efficiency and no out-of-range cutoff.',
    });
  }

  // 4. Volume / TVL Turnover & Volatility
  const turnover = input.liquidityUsd > 0 ? input.volume24hUsd / input.liquidityUsd : 0;
  if (turnover > 8) {
    score += 15;
    checks.push({
      id: 'turnover',
      title: `Extreme Turnover (${turnover.toFixed(1)}x Vol/TVL)`,
      severity: 'warn',
      detail: 'High fee APR potential, but elevated volume spikes often decay rapidly after launch hype.',
    });
  } else if (input.dailyVolatility > 0.12) {
    score += 15;
    checks.push({
      id: 'turnover',
      title: `High Realized Volatility (${(input.dailyVolatility * 100).toFixed(1)}%/day)`,
      severity: 'warn',
      detail: 'Elevated daily variance increases impermanent loss and shortens safe rebalance intervals.',
    });
  } else {
    checks.push({
      id: 'turnover',
      title: `Balanced Turnover (${turnover.toFixed(2)}x Vol/TVL)`,
      severity: 'ok',
      detail: '24h volume relative to pool TVL is within sustainable historical bands.',
    });
  }

  const clampedScore = Math.min(100, Math.max(0, Math.round(score)));
  let tier: RiskAssessment['tier'] = 'Low';
  if (clampedScore >= 70) tier = 'High';
  else if (clampedScore >= 45) tier = 'Elevated';
  else if (clampedScore >= 25) tier = 'Moderate';

  return { score: clampedScore, tier, checks };
}
