export function formatUsd(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (compact) {
    if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: abs < 1 && abs > 0 ? 4 : 2,
    maximumFractionDigits: abs < 1 && abs > 0 ? 4 : 2,
  }).format(value);
}

export function formatPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '—';
  if (price >= 1000) return `$${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (price >= 1) return `$${price.toFixed(4)}`;
  if (price >= 0.01) return `$${price.toFixed(5)}`;
  if (price >= 0.0001) return `$${price.toFixed(6)}`;
  return `$${price.toExponential(3)}`;
}

export function formatPct(decimal: number, digits = 2, showSign = true): string {
  if (!Number.isFinite(decimal)) return '—';
  const pct = decimal * 100;
  const sign = showSign && pct > 0 ? '+' : '';
  if (Math.abs(pct) >= 1000) {
    return `${sign}${pct.toLocaleString('en-US', { maximumFractionDigits: 0 })}%`;
  }
  return `${sign}${pct.toFixed(digits)}%`;
}

export function formatDays(days: number | null): string {
  if (days === null || !Number.isFinite(days)) return '∞';
  if (days === 0) return '0d';
  if (days < 1) return '<1d';
  if (days > 999) return '>999d';
  return `${days.toFixed(1)}d`;
}

export function shortAddress(addr: string, head = 4, tail = 4): string {
  if (!addr || addr.length <= head + tail + 3) return addr || '—';
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

export function formatTokenSupply(rawSupply: string, decimals: number): string {
  try {
    const raw = BigInt(rawSupply);
    if (raw === 0n) return '0 (Native/Wrapped)';
    const divisor = 10n ** BigInt(Math.min(decimals, 18));
    const whole = Number(raw / divisor);
    if (whole >= 1_000_000_000) return `${(whole / 1_000_000_000).toFixed(2)}B`;
    if (whole >= 1_000_000) return `${(whole / 1_000_000).toFixed(2)}M`;
    if (whole >= 1_000) return `${(whole / 1_000).toFixed(1)}K`;
    return whole.toLocaleString('en-US');
  } catch {
    return rawSupply;
  }
}
