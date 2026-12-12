# GeckoLP — Solana LP Fee vs. Impermanent Loss Planner & Risk Analyzer

**GeckoLP** is a math-verified Liquidity Provider (LP) Fee vs. Impermanent Loss (IL) simulator and on-chain risk analyzer built for Solana AMMs (Raydium, Orca Whirlpools, Meteora DLMM, PumpSwap) for the **CoinGecko × Superteam "Long Tail" Hackathon (Trading & Financial Markets track)**.

> **Live Demo:** [https://lazarusneonlab-tech.github.io/geckolp-solana/](https://lazarusneonlab-tech.github.io/geckolp-solana/)  
> **Demo Video (1:04):** [https://youtu.be/SnXCxKJj1Ic](https://youtu.be/SnXCxKJj1Ic)

## Screenshots

### Overview — Live Solana Pools, KPIs & CLMM Range Planner
![GeckoLP Overview](docs/screenshots/geckolp-overview.png)

### Interactive Payoff Curve & Net PnL Break-Even Scenario Matrix
![GeckoLP Payoff Curve and Scenarios](docs/screenshots/geckolp-payoff-scenarios.png)

### 30-Day Realized Volatility & Solana Mainnet On-Chain Risk Audit
![GeckoLP Volatility and On-Chain Risk Audit](docs/screenshots/geckolp-risk-audit.png)

## Key Features

- **Exact Analytical AMM & CLMM Math (`src/lib/lpMath.ts`)**
  - Constant-Product AMM ($x \cdot y = k$) IL: $\text{IL}(k) = \frac{2\sqrt{k}}{1+k} - 1$ (verified: $2\times$ move $= -5.7191\%$).
  - Concentrated Liquidity (CLMM $[P_a, P_b]$) virtual reserve math with exact token conversion at range boundaries (100% base below $P_a$, 100% quote above $P_b$) and capital efficiency multiplier.
  - Fee APR model: $\text{APR}_{\text{full}} = \frac{\text{Volume}_{24\text{h}} \times \text{FeeTier}}{\text{Liquidity}_{\text{USD}}} \times 365$, with prudently capped CLMM concentration scaling and linear in-range path weighting.
- **Interactive SVG Payoff Curve & Scenario Matrix**
  - Compares **HODL**, **LP (No Fees)**, and **LP + Fees** across `-50%`, `-25%`, `0%`, `+25%`, `+50%`, and `+100%` price moves with exact break-even days.
- **30-Day Realized Volatility Range Recommender**
  - Computes daily log-return standard deviation ($\sigma_d$) and annualized volatility from real 30-day OHLCV candles to generate 1-click **Conservative (±2.0σ)**, **Balanced (±1.25σ)**, and **Tight (±0.75σ)** CLMM range presets.
- **Risk Controls & On-Chain Audit**
  - Evaluates pool depth warnings, volume-to-TVL turnover, out-of-range alerts, and live SPL token Mint/Freeze authority status.

## How Coingecko API is used

1. **GeckoTerminal Solana DEX API (`https://api.geckoterminal.com/api/v2/...`)**
   - `GET /networks/solana/trending_pools?page=1&include=base_token,quote_token,dex` — populates live trending Solana pools across Raydium, Orca, Meteora, and PumpSwap with TVL, 24h volume, 24h price change, and token metadata.
   - `GET /search/pools?query={q}&network=solana&include=base_token,quote_token,dex` — instant search across Solana pools by symbol or address.
   - `GET /networks/solana/pools/{pool_address}/ohlcv/day?aggregate=1&limit=30` — retrieves 30 days of real daily OHLCV candles to compute realized volatility and calibrate CLMM range bands.
2. **CoinGecko REST API (`https://api.coingecko.com/api/v3/simple/price`)**
   - Fetches live `SOL` benchmark pricing and cross-checks base/quote token USD spot prices via `coingecko_coin_id`.
   - Supports optional **BYO CoinGecko Demo or Pro API Key** configured in the in-app **API Key** modal (persisted only in browser `localStorage`) or via `.env` (`VITE_COINGECKO_API_KEY`).
3. **Resilience**: All API requests pass through a 60-second TTL cache with in-flight deduplication and exponential backoff retry on HTTP `429` / `5xx` / transient network errors.

Market data powered by [CoinGecko API](https://www.coingecko.com/en/api) and [GeckoTerminal](https://www.geckoterminal.com).

## How Solana is used

- Connects directly from the browser to a CORS-enabled Solana Mainnet JSON-RPC endpoint (`https://solana-rpc.publicnode.com`, customizable in Settings).
- Calls `getAccountInfo` with `encoding: "jsonParsed"` on both the **Base** and **Quote** SPL token mint addresses of every selected pool.
- Displays live on-chain **decimals**, **total supply**, **Mint Authority (`Revoked` vs `Active`)**, **Freeze Authority (`Revoked` vs `Active`)**, and the verified **Solana Mainnet Slot #** inside the Risk Controls & On-Chain Audit card.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Run unit tests (verifies exact IL, CLMM, APR, break-even, and risk math)
npm test

# 3. Start local dev server
npm run dev

# 4. Production build
npm run build
```

### Optional Environment Variables

Copy `.env.example` to `.env` if you want to supply a default CoinGecko Demo/Pro API key or custom Solana RPC URL at build time:

```bash
cp .env.example .env
```

Never commit `.env` or real API keys.
