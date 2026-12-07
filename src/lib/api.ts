/**
 * Live Data Layer for GeckoLP
 *
 * Sources (all verified CORS `*` for GitHub Pages):
 *  1. GeckoTerminal Solana API (trending pools, search pools, 30d OHLCV)
 *  2. CoinGecko REST API (spot price benchmark & optional BYO Demo/Pro API key)
 *  3. Solana Mainnet RPC via PublicNode (getAccountInfo jsonParsed for SPL mint verification)
 *
 * Features 60-second in-memory TTL cache + exponential backoff retry on HTTP 429 / 5xx / TypeError.
 */

import type { OhlcvCandle } from './lpMath';
import { formatTokenSupply } from './format';

const GECKO_TERMINAL_BASE = 'https://api.geckoterminal.com/api/v2';
const COINGECKO_PUBLIC_BASE = 'https://api.coingecko.com/api/v3';
const COINGECKO_PRO_BASE = 'https://pro-api.coingecko.com/api/v3';
export const DEFAULT_SOLANA_RPC =
  (import.meta.env?.VITE_SOLANA_RPC_URL as string | undefined)?.trim() ||
  'https://solana-rpc.publicnode.com';

const CACHE_TTL_MS = 60_000;
const SETTINGS_STORAGE_KEY = 'geckolp_api_settings_v1';

export interface ApiSettings {
  coingeckoApiKey: string;
  coingeckoTier: 'public' | 'demo' | 'pro';
  solanaRpcUrl: string;
}

export function loadApiSettings(): ApiSettings {
  const envKey = (import.meta.env?.VITE_COINGECKO_API_KEY as string | undefined)?.trim() || '';
  const envTierRaw = (import.meta.env?.VITE_COINGECKO_API_TIER as string | undefined)?.trim() || '';
  const envTier: ApiSettings['coingeckoTier'] =
    envKey && envTierRaw === 'pro' ? 'pro' : envKey ? 'demo' : 'public';

  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ApiSettings>;
      return {
        coingeckoApiKey: typeof parsed.coingeckoApiKey === 'string' ? parsed.coingeckoApiKey : envKey,
        coingeckoTier:
          parsed.coingeckoTier === 'pro' || parsed.coingeckoTier === 'demo' || parsed.coingeckoTier === 'public'
            ? parsed.coingeckoTier
            : envTier,
        solanaRpcUrl:
          typeof parsed.solanaRpcUrl === 'string' && parsed.solanaRpcUrl.trim()
            ? parsed.solanaRpcUrl.trim()
            : DEFAULT_SOLANA_RPC,
      };
    }
  } catch {
    // ignore storage errors
  }

  return {
    coingeckoApiKey: envKey,
    coingeckoTier: envTier,
    solanaRpcUrl: DEFAULT_SOLANA_RPC,
  };
}

export function saveApiSettings(settings: ApiSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs = CACHE_TTL_MS): void {
  memoryCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry<T>(
  url: string,
  init?: RequestInit,
  cacheKey?: string,
  maxRetries = 3
): Promise<T> {
  if (cacheKey) {
    const hit = getCached<T>(cacheKey);
    if (hit !== null) return hit;
    const inflight = inflightRequests.get(cacheKey);
    if (inflight) return inflight as Promise<T>;
  }

  const runner = (async (): Promise<T> => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await fetch(url, init);
        if (res.status === 429 || res.status >= 500) {
          if (attempt < maxRetries) {
            const retryAfter = Number(res.headers.get('retry-after'));
            const delay = Number.isFinite(retryAfter) && retryAfter > 0
              ? Math.min(retryAfter * 1000, 6000)
              : 800 * 2 ** attempt + Math.random() * 250;
            await sleep(delay);
            continue;
          }
          throw new Error(`HTTP ${res.status}: ${res.statusText || 'Rate limited / server error'}`);
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: ${res.statusText || 'Request failed'}`);
        }
        const json = (await res.json()) as T;
        if (cacheKey) setCached(cacheKey, json);
        return json;
      } catch (err) {
        lastError = err;
        // Retry on TypeError (transient network/CORS hiccup)
        if (err instanceof TypeError && attempt < maxRetries) {
          await sleep(700 * 2 ** attempt + Math.random() * 200);
          continue;
        }
        if (attempt >= maxRetries) break;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Network request failed');
  })();

  if (cacheKey) {
    inflightRequests.set(cacheKey, runner);
    try {
      return await runner;
    } finally {
      inflightRequests.delete(cacheKey);
    }
  }
  return runner;
}

export interface TokenMeta {
  address: string;
  symbol: string;
  name: string;
  decimals: number | null;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
}

export interface SolanaPool {
  id: string;
  address: string;
  name: string;
  dexId: string;
  dexName: string;
  baseTokenPriceUsd: number;
  quoteTokenPriceUsd: number;
  baseToQuotePrice: number;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number; // percentage number e.g. -4.5 for -4.5%
  fdvUsd: number | null;
  poolCreatedAt: string | null;
  inferredFeeBps: number;
  isClmmLikely: boolean;
  baseToken: TokenMeta;
  quoteToken: TokenMeta;
}

interface RawGtIncluded {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
    decimals?: number;
    image_url?: string;
    coingecko_coin_id?: string | null;
  };
}

interface RawGtPool {
  id: string;
  attributes: {
    address: string;
    name: string;
    base_token_price_usd?: string | null;
    quote_token_price_usd?: string | null;
    base_token_price_quote_token?: string | null;
    reserve_in_usd?: string | null;
    fdv_usd?: string | null;
    pool_created_at?: string | null;
    price_change_percentage?: { h24?: string | null };
    volume_usd?: { h24?: string | null };
  };
  relationships?: {
    base_token?: { data?: { id: string } };
    quote_token?: { data?: { id: string } };
    dex?: { data?: { id: string } };
  };
}

interface RawGtResponse {
  data?: RawGtPool[];
  included?: RawGtIncluded[];
}

function inferFeeBps(poolName: string, dexId: string): number {
  const pctMatch = poolName.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pctMatch) {
    const bps = Math.round(parseFloat(pctMatch[1]) * 100);
    if (bps >= 1 && bps <= 500) return bps;
  }
  const lowerDex = dexId.toLowerCase();
  if (lowerDex.includes('orca')) return 5;
  if (lowerDex.includes('meteora')) return 20;
  if (lowerDex.includes('clmm')) return 25;
  if (lowerDex.includes('pumpswap')) return 25;
  return 25;
}

function parseGtPools(raw: RawGtResponse): SolanaPool[] {
  const includedMap = new Map<string, RawGtIncluded>();
  for (const item of raw.included ?? []) {
    includedMap.set(item.id, item);
  }

  const pools: SolanaPool[] = [];
  for (const item of raw.data ?? []) {
    const attrs = item.attributes;
    if (!attrs?.address) continue;

    const baseId = item.relationships?.base_token?.data?.id ?? '';
    const quoteId = item.relationships?.quote_token?.data?.id ?? '';
    const dexId = item.relationships?.dex?.data?.id ?? 'solana-dex';

    const baseInc = includedMap.get(baseId)?.attributes;
    const quoteInc = includedMap.get(quoteId)?.attributes;
    const dexInc = includedMap.get(dexId)?.attributes;

    const [fallbackBase, fallbackQuote] = (attrs.name || 'BASE / QUOTE')
      .split('/')
      .map((s) => s.trim().split(' ')[0]);

    const baseAddr = baseInc?.address || baseId.replace(/^solana_/, '');
    const quoteAddr = quoteInc?.address || quoteId.replace(/^solana_/, '');

    const basePriceUsd = Number(attrs.base_token_price_usd) || 0;
    const quotePriceUsd = Number(attrs.quote_token_price_usd) || 1;
    const baseToQuote =
      Number(attrs.base_token_price_quote_token) ||
      (quotePriceUsd > 0 ? basePriceUsd / quotePriceUsd : basePriceUsd);

    const dexName = dexInc?.name || dexId.replace(/-/g, ' ');
    const isClmmLikely = /clmm|whirlpool|orca|meteora|dlmm/i.test(`${dexId} ${dexName} ${attrs.name}`);

    pools.push({
      id: item.id,
      address: attrs.address,
      name: attrs.name,
      dexId,
      dexName,
      baseTokenPriceUsd: basePriceUsd,
      quoteTokenPriceUsd: quotePriceUsd,
      baseToQuotePrice: baseToQuote > 0 ? baseToQuote : basePriceUsd,
      liquidityUsd: Number(attrs.reserve_in_usd) || 0,
      volume24hUsd: Number(attrs.volume_usd?.h24) || 0,
      priceChange24hPct: Number(attrs.price_change_percentage?.h24) || 0,
      fdvUsd: attrs.fdv_usd ? Number(attrs.fdv_usd) : null,
      poolCreatedAt: attrs.pool_created_at ?? null,
      inferredFeeBps: inferFeeBps(attrs.name, dexId),
      isClmmLikely,
      baseToken: {
        address: baseAddr,
        symbol: baseInc?.symbol || fallbackBase || 'BASE',
        name: baseInc?.name || fallbackBase || 'Base Token',
        decimals: typeof baseInc?.decimals === 'number' ? baseInc.decimals : null,
        imageUrl: baseInc?.image_url && baseInc.image_url !== 'missing.png' ? baseInc.image_url : null,
        coingeckoCoinId: baseInc?.coingecko_coin_id ?? null,
      },
      quoteToken: {
        address: quoteAddr,
        symbol: quoteInc?.symbol || fallbackQuote || 'QUOTE',
        name: quoteInc?.name || fallbackQuote || 'Quote Token',
        decimals: typeof quoteInc?.decimals === 'number' ? quoteInc.decimals : null,
        imageUrl: quoteInc?.image_url && quoteInc.image_url !== 'missing.png' ? quoteInc.image_url : null,
        coingeckoCoinId: quoteInc?.coingecko_coin_id ?? null,
      },
    });
  }

  return pools;
}

export async function fetchTrendingSolanaPools(): Promise<SolanaPool[]> {
  const url = `${GECKO_TERMINAL_BASE}/networks/solana/trending_pools?page=1&include=base_token,quote_token,dex`;
  const raw = await fetchJsonWithRetry<RawGtResponse>(url, { headers: { Accept: 'application/json' } }, 'gt:trending');
  return parseGtPools(raw);
}

export async function searchSolanaPools(query: string): Promise<SolanaPool[]> {
  const trimmed = query.trim();
  if (!trimmed) return fetchTrendingSolanaPools();
  const url = `${GECKO_TERMINAL_BASE}/search/pools?query=${encodeURIComponent(trimmed)}&network=solana&include=base_token,quote_token,dex`;
  const raw = await fetchJsonWithRetry<RawGtResponse>(
    url,
    { headers: { Accept: 'application/json' } },
    `gt:search:${trimmed.toLowerCase()}`
  );
  return parseGtPools(raw);
}

interface RawOhlcvResponse {
  data?: {
    attributes?: {
      ohlcv_list?: Array<[number, number, number, number, number, number]>;
    };
  };
}

export async function fetchPoolOhlcv(poolAddress: string, limit = 30): Promise<OhlcvCandle[]> {
  const url = `${GECKO_TERMINAL_BASE}/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/day?aggregate=1&limit=${limit}`;
  const raw = await fetchJsonWithRetry<RawOhlcvResponse>(
    url,
    { headers: { Accept: 'application/json' } },
    `gt:ohlcv:${poolAddress}:${limit}`
  );
  const list = raw.data?.attributes?.ohlcv_list ?? [];
  return list
    .map(([timestamp, open, high, low, close, volume]) => ({
      timestamp,
      open: Number(open),
      high: Number(high),
      low: Number(low),
      close: Number(close),
      volume: Number(volume),
    }))
    .filter((c) => Number.isFinite(c.close) && c.close > 0)
    .sort((a, b) => a.timestamp - b.timestamp);
}

export interface CoingeckoSpotPrice {
  usd: number;
  usd_24h_change?: number;
}

export async function fetchCoingeckoSpotPrices(
  coinIds: string[],
  settings: ApiSettings
): Promise<Record<string, CoingeckoSpotPrice>> {
  const uniqueIds = Array.from(new Set(coinIds.filter(Boolean))).sort();
  if (uniqueIds.length === 0) return {};

  const isPro = settings.coingeckoTier === 'pro' && Boolean(settings.coingeckoApiKey);
  const base = isPro ? COINGECKO_PRO_BASE : COINGECKO_PUBLIC_BASE;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (settings.coingeckoApiKey) {
    if (isPro) {
      headers['x-cg-pro-api-key'] = settings.coingeckoApiKey;
    } else if (settings.coingeckoTier === 'demo') {
      headers['x-cg-demo-api-key'] = settings.coingeckoApiKey;
    }
  }

  const url = `${base}/simple/price?ids=${encodeURIComponent(uniqueIds.join(','))}&vs_currencies=usd&include_24hr_change=true`;
  const cacheKey = `cg:simple:${settings.coingeckoTier}:${uniqueIds.join(',')}`;
  return fetchJsonWithRetry<Record<string, CoingeckoSpotPrice>>(url, { headers }, cacheKey, 2);
}

export interface SplMintOnChainInfo {
  address: string;
  decimals: number;
  supply: string;
  formattedSupply: string;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isInitialized: boolean;
  ownerProgram: string;
  slot: number;
}

interface SolanaRpcResponse {
  result?: {
    context?: { slot?: number };
    value?: {
      owner?: string;
      data?: {
        parsed?: {
          type?: string;
          info?: {
            decimals?: number;
            supply?: string;
            mintAuthority?: string | null;
            freezeAuthority?: string | null;
            isInitialized?: boolean;
          };
        };
      };
    } | null;
  };
  error?: { message?: string };
}

export async function fetchSplMintInfo(
  mintAddress: string,
  rpcUrl: string = DEFAULT_SOLANA_RPC
): Promise<SplMintOnChainInfo> {
  const cacheKey = `sol:mint:${rpcUrl}:${mintAddress}`;
  const res = await fetchJsonWithRetry<SolanaRpcResponse>(
    rpcUrl,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getAccountInfo',
        params: [mintAddress, { encoding: 'jsonParsed' }],
      }),
    },
    cacheKey,
    2
  );

  if (res.error) {
    throw new Error(res.error.message || 'Solana RPC error');
  }

  const slot = res.result?.context?.slot ?? 0;
  const val = res.result?.value;
  const info = val?.data?.parsed?.info;
  if (!val || !info) {
    throw new Error('Mint account not found or not an SPL mint');
  }

  const decimals = typeof info.decimals === 'number' ? info.decimals : 0;
  const supply = typeof info.supply === 'string' ? info.supply : '0';

  return {
    address: mintAddress,
    decimals,
    supply,
    formattedSupply: formatTokenSupply(supply, decimals),
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    isInitialized: Boolean(info.isInitialized),
    ownerProgram: val.owner || 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    slot,
  };
}
