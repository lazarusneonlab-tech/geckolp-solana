import test from 'node:test';
import assert from 'node:assert/strict';
import {
  constantProductIL,
  constantProductPositionMetrics,
  clmmPositionMetrics,
  clmmCapitalEfficiency,
  estimateFeeApr,
  computeOhlcvVolatility,
  buildScenarioTable,
  assessPoolRisk,
  type OhlcvCandle,
} from './lpMath.ts';

test('constantProductIL matches exact analytical AMM formula', () => {
  // 1x price move -> 0% IL
  assert.equal(constantProductIL(1), 0);

  // 2x price move -> (2*sqrt(2))/3 - 1 = -0.0571909584 (-5.72%)
  const il2x = constantProductIL(2);
  assert.ok(Math.abs(il2x - -0.0571909584) < 1e-7, `Expected -5.7191%, got ${il2x}`);

  // 0.5x price move -> identical symmetry to 2x (-5.72%)
  const ilHalf = constantProductIL(0.5);
  assert.ok(Math.abs(ilHalf - il2x) < 1e-12);

  // 4x price move -> (2*2)/5 - 1 = -0.20 (-20.0%)
  const il4x = constantProductIL(4);
  assert.ok(Math.abs(il4x - -0.2) < 1e-12);
});

test('constantProductPositionMetrics computes exact HODL vs LP values', () => {
  const res = constantProductPositionMetrics(10_000, 100, 200);
  // Initially 50 base ($5,000) + 5,000 quote ($5,000)
  // At $200: HODL = 50*200 + 5000 = $15,000
  assert.ok(Math.abs(res.hodlValueUsd - 15_000) < 1e-6);
  // LP = 15,000 * (2*sqrt(2)/3) = 14,142.1356237
  assert.ok(Math.abs(res.lpValueUsd - 14_142.1356237) < 1e-4);
  assert.ok(Math.abs(res.ilPct - -0.0571909584) < 1e-7);
});

test('CLMM concentrates liquidity and amplifies IL relative to constant product', () => {
  const cp = constantProductPositionMetrics(10_000, 100, 125);
  const wideClmm = clmmPositionMetrics({
    depositUsd: 10_000,
    entryPrice: 100,
    targetPrice: 125,
    lowerPrice: 50,
    upperPrice: 200,
  });
  const tightClmm = clmmPositionMetrics({
    depositUsd: 10_000,
    entryPrice: 100,
    targetPrice: 125,
    lowerPrice: 80,
    upperPrice: 125,
  });

  // Narrower range has strictly higher capital efficiency and larger magnitude IL
  assert.ok(tightClmm.capitalEfficiency > wideClmm.capitalEfficiency);
  assert.ok(wideClmm.capitalEfficiency > cp.capitalEfficiency);
  assert.ok(tightClmm.ilPct < wideClmm.ilPct, 'Tight CLMM should have deeper negative IL than wide CLMM');
  assert.ok(wideClmm.ilPct < cp.ilPct, 'Wide CLMM should have deeper negative IL than full-range CP');

  // At upper boundary (targetPrice === upperPrice), position converts 100% to quote token
  assert.equal(tightClmm.rangePosition, 'above');
  assert.equal(tightClmm.inRange, false);
  assert.ok(Math.abs(tightClmm.targetBaseQty) < 1e-9);
  assert.ok(tightClmm.targetQuoteQty > 0);
});

test('CLMM converts 100% to base token below lowerPrice', () => {
  const below = clmmPositionMetrics({
    depositUsd: 10_000,
    entryPrice: 100,
    targetPrice: 70,
    lowerPrice: 80,
    upperPrice: 120,
  });

  assert.equal(below.rangePosition, 'below');
  assert.equal(below.inRange, false);
  assert.ok(Math.abs(below.targetQuoteQty) < 1e-9);
  assert.ok(below.targetBaseQty > 0);
  // Below Pa, LP value is purely targetBaseQty * targetPrice
  assert.ok(Math.abs(below.lpValueUsd - below.targetBaseQty * 70) < 1e-6);
});

test('CLMM approaches constant-product IL as range approaches (0, inf)', () => {
  const cp = constantProductPositionMetrics(10_000, 100, 200);
  const ultraWide = clmmPositionMetrics({
    depositUsd: 10_000,
    entryPrice: 100,
    targetPrice: 200,
    lowerPrice: 0.0001,
    upperPrice: 10_000_000,
  });
  assert.ok(Math.abs(ultraWide.ilPct - cp.ilPct) < 1e-3);
});

test('estimateFeeApr computes exact (volume24h * feeTier / liquidityUsd) * 365', () => {
  // $1,000,000 daily volume, $2,000,000 TVL, 25 bps (0.25%)
  // Daily fees = $2,500 -> daily yield = 0.00125 -> APR = 0.45625 (45.625%)
  const res = estimateFeeApr({
    volume24hUsd: 1_000_000,
    liquidityUsd: 2_000_000,
    feeTierBps: 25,
    mode: 'constant-product',
  });
  assert.ok(Math.abs(res.fullRangeApr - 0.45625) < 1e-9);
  assert.ok(Math.abs(res.effectiveApr - 0.45625) < 1e-9);
  assert.ok(Math.abs(res.dailyFeeRate - 0.00125) < 1e-9);

  // CLMM mode multiplies by capped capital efficiency
  const clmmRes = estimateFeeApr({
    volume24hUsd: 1_000_000,
    liquidityUsd: 2_000_000,
    feeTierBps: 25,
    mode: 'clmm',
    entryPrice: 100,
    lowerPrice: 80,
    upperPrice: 125,
  });
  const eff = clmmCapitalEfficiency(100, 80, 125);
  assert.ok(eff > 4);
  assert.ok(Math.abs(clmmRes.effectiveApr - res.fullRangeApr * Math.min(eff, 12)) < 1e-9);
});

test('buildScenarioTable verifies Net PnL and break-even days', () => {
  const feeApr = estimateFeeApr({
    volume24hUsd: 1_000_000,
    liquidityUsd: 2_000_000,
    feeTierBps: 25,
    mode: 'constant-product',
  });
  // Daily fees on $10,000 = $12.50/day
  const rows = buildScenarioTable({
    depositUsd: 10_000,
    entryPrice: 100,
    mode: 'constant-product',
    lowerPrice: 50,
    upperPrice: 200,
    horizonDays: 30,
    feeApr,
  });

  assert.equal(rows.length, 6);
  const flat = rows.find((r) => r.movePct === 0)!;
  assert.equal(flat.ilPct, 0);
  assert.equal(flat.breakEvenDays, 0);
  assert.ok(Math.abs(flat.estimatedFeesUsd - 375) < 1e-6);
  assert.ok(Math.abs(flat.netVsHodlUsd - 375) < 1e-6);

  const double = rows.find((r) => r.movePct === 1.0)!;
  // IL USD at 2x on $10k = -857.8644; at $12.50/day -> 68.629 days to break even
  assert.ok(double.breakEvenDays !== null);
  assert.ok(Math.abs(double.breakEvenDays! - 68.62915) < 0.01);
});

test('computeOhlcvVolatility derives daily std dev and ordered range bands', () => {
  const candles: OhlcvCandle[] = [];
  let price = 100;
  for (let i = 0; i < 30; i++) {
    const step = i % 2 === 0 ? 1.04 : 0.965;
    const next = price * step;
    candles.push({
      timestamp: 1700000000 + i * 86400,
      open: price,
      high: Math.max(price, next) * 1.01,
      low: Math.min(price, next) * 0.99,
      close: next,
      volume: 1_000_000,
    });
    price = next;
  }

  const vol = computeOhlcvVolatility(candles, price, 14);
  assert.equal(vol.sampleDays, 30);
  assert.ok(vol.dailyVolatility > 0.03 && vol.dailyVolatility < 0.06);
  assert.ok(vol.recommendations.tight.widthPct < vol.recommendations.balanced.widthPct);
  assert.ok(vol.recommendations.balanced.widthPct < vol.recommendations.conservative.widthPct);
});

test('assessPoolRisk flags shallow depth, active mint authority, and out-of-range CLMM', () => {
  const risk = assessPoolRisk({
    liquidityUsd: 25_000,
    volume24hUsd: 300_000,
    mode: 'clmm',
    entryPrice: 130,
    lowerPrice: 80,
    upperPrice: 120,
    horizonDays: 30,
    dailyVolatility: 0.08,
    baseMintAuthority: 'FakeAuth11111111111111111111111111111111111',
    baseFreezeAuthority: null,
    quoteMintAuthority: null,
    quoteFreezeAuthority: null,
    baseSymbol: 'MEME',
    quoteSymbol: 'SOL',
  });

  assert.equal(risk.tier, 'High');
  assert.ok(risk.score >= 70);
  assert.ok(risk.checks.some((c) => c.id === 'depth' && c.severity === 'danger'));
  assert.ok(risk.checks.some((c) => c.id === 'authorities' && c.severity === 'danger'));
  assert.ok(risk.checks.some((c) => c.id === 'range' && c.severity === 'danger'));
});
