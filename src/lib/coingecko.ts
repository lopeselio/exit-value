import "server-only";
import { cacheLife } from "next/cache";

const BASE_URL = process.env.COINGECKO_BASE_URL ?? "https://pro-api.coingecko.com/api/v3";

export class CoinGeckoError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** When CoinGecko last said this app's monthly credits are used up (0 = not seen in this server instance). */
let creditsOutAt = 0;
const CREDITS_OUT = "CoinGecko data is unavailable right now: this app's monthly CoinGecko API credits are used up.";

/**
 * What to tell the user when data couldn't load: the real reason if the credits are used up, otherwise a retry hint.
 * Pages that catch CoinGecko failures use this instead of a fixed "try again" line.
 */
export function unavailable(what: string): string {
  return Date.now() - creditsOutAt < 60 * 60 * 1000 ? `${what} ${CREDITS_OUT}` : `${what} Try again in a minute.`;
}

async function cg<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CoinGeckoError(500, "COINGECKO_API_KEY is not set");

  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const res = await fetch(`${BASE_URL}${path}${qs.size ? `?${qs}` : ""}`, {
    headers: { "x-cg-pro-api-key": key, accept: "application/json" },
  });
  if (!res.ok) {
    // Out of monthly credits (error_code 10006) also comes back as an error status; say so instead of "try again".
    const body = await res.text().catch(() => "");
    if (/credit limit|10006/i.test(body)) {
      creditsOutAt = Date.now();
      throw new CoinGeckoError(res.status, CREDITS_OUT);
    }
    const msg =
      res.status === 429 ? "Rate limited by CoinGecko, try again in a minute" :
      res.status === 404 ? "Wallet not found" :
      res.status === 400 ? "Invalid wallet address" :
      `CoinGecko API error (${res.status})`;
    throw new CoinGeckoError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

export interface WalletBalance {
  network: string;
  address: string;
  token_type: "native" | "spl" | "erc20";
  name: string;
  symbol: string;
  decimals: number;
  coingecko_coin_id: string | null;
  balance_raw: string;
  balance: string | null;
  price_usd: string | null;
  value_usd: string | null;
  h24_price_change_percentage: string | null;
  total_reserve_in_usd: string | null;
}

interface BalancesResponse {
  data: { attributes: { wallet_address: string; total_value_usd: string; total_holdings: number; balances: WalletBalance[] } };
}

export interface TokenPnl {
  address: string;
  symbol: string;
  realized_pnl_usd: string | null;
  unrealized_pnl_usd: string | null;
  average_buy_price_usd: string | null;
  total_buy_usd: string | null;
}

interface PnlResponse {
  data: { attributes: { total_realized_pnl_usd: string; total_unrealized_pnl_usd: string; token_stats: TokenPnl[] } };
}

/** Top holdings by USD value (one page of up to 100), Solana only. */
export async function getSolanaBalances(wallet: string) {
  "use cache";
  cacheLife("hours");
  const r = await cg<BalancesResponse>(`/onchain/wallets/${wallet}/balances`, {
    networks: "solana",
    sort: "value_usd_desc",
    value_usd_min: 0.01,
    per_page: 100,
  });
  return r.data.attributes;
}

/** Per-token PnL. Failure here should not break the page, so callers may catch. */
export async function getSolanaPnl(wallet: string) {
  "use cache";
  cacheLife("hours");
  const r = await cg<PnlResponse>(`/onchain/wallets/${wallet}/pnl`, {
    networks: "solana",
    sort: "unrealized_pnl_usd_desc",
    per_page: 300,
  });
  return r.data.attributes;
}

export interface Holder {
  rank: number;
  address: string;
  label: string | null;
  percentage: string;
  value: string | null;
}

/** Top holders of a token (Solana max 40). Analyst+. */
export async function getTopHolders(token: string, n = 20): Promise<Holder[]> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{ data: { attributes: { holders: Holder[] } } }>(
    `/onchain/networks/solana/tokens/${token}/top_holders`,
    { holders: n },
  );
  return r.data.attributes.holders ?? [];
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string;
  reserveUsd: number;
  lockedPct: number | null;
  h1: { buys: number; sells: number; sellers: number; buyers: number };
  h24: { buys: number; sells: number };
  change1h: number | null;
  createdAt: string | null;
}

interface PoolResource {
  attributes: {
    address: string; name: string; reserve_in_usd: string | null; locked_liquidity_percentage: string | null;
    pool_created_at: string | null; price_change_percentage: Record<string, string | null>;
    transactions: Record<string, { buys: number; sells: number; buyers?: number; sellers?: number }>;
  };
  relationships: { dex: { data: { id: string } } };
}

/** A token's top pools on Solana, most liquid first. */
export async function getTokenPools(token: string): Promise<PoolSummary[]> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{ data: PoolResource[] }>(`/onchain/networks/solana/tokens/${token}/pools`, { page: 1 });
  return (r.data ?? []).map(({ attributes: a, relationships }) => ({
    address: a.address,
    name: a.name,
    dex: relationships.dex.data.id,
    reserveUsd: Number(a.reserve_in_usd ?? 0),
    lockedPct: a.locked_liquidity_percentage == null ? null : Number(a.locked_liquidity_percentage),
    h1: {
      buys: a.transactions?.h1?.buys ?? 0, sells: a.transactions?.h1?.sells ?? 0,
      buyers: a.transactions?.h1?.buyers ?? 0, sellers: a.transactions?.h1?.sellers ?? 0,
    },
    h24: { buys: a.transactions?.h24?.buys ?? 0, sells: a.transactions?.h24?.sells ?? 0 },
    change1h: a.price_change_percentage?.h1 == null ? null : Number(a.price_change_percentage.h1),
    createdAt: a.pool_created_at,
  }));
}

export interface LiquidityEvent {
  kind: "add" | "remove";
  volumeUsd: number;
  at: string;
  tx: string;
}

/**
 * Recent add/remove liquidity events for a pool. CoinGecko tracks these only for some DEXes
 * (e.g. PumpSwap, Meteora DAMM v2); returns null when the pool's DEX is not tracked.
 */
export async function getLiquidityEvents(pool: string): Promise<LiquidityEvent[] | null> {
  "use cache";
  cacheLife("hours");
  try {
    const r = await cg<{ data: { attributes: Record<string, string> }[] }>(
      `/onchain/networks/solana/pools/${pool}/liquidity_events`,
    );
    return (r.data ?? []).map(({ attributes: a }) => ({
      kind: (a.kind === "remove" ? "remove" : "add") as "add" | "remove",
      volumeUsd: Number(a.volume_in_usd ?? 0),
      at: a.block_timestamp,
      tx: a.tx_hash,
    }));
  } catch (e) {
    if (e instanceof CoinGeckoError && e.status === 400) return null;
    throw e;
  }
}

export interface TokenInfo {
  name: string;
  symbol: string;
  image_url: string | null;
  gt_score: number | null;
  mint_authority: string | null;
  freeze_authority: string | null;
  is_honeypot: boolean | "unknown" | null;
  developer_holding_percentage: string | null;
  holders: { count: number; distribution_percentage: Record<string, string> } | null;
}

export async function getTokenInfo(token: string): Promise<TokenInfo> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{ data: { attributes: TokenInfo } }>(`/onchain/networks/solana/tokens/${token}/info`);
  return r.data.attributes;
}

export interface TokenMarket {
  name: string;
  symbol: string;
  decimals: number;
  price_usd: string | null;
  fdv_usd: string | null;
  market_cap_usd: string | null;
  total_reserve_in_usd: string | null;
  volume_usd: { h24: string | null };
}

export async function getTokenMarket(token: string): Promise<TokenMarket> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{ data: { attributes: TokenMarket } }>(`/onchain/networks/solana/tokens/${token}`);
  return r.data.attributes;
}

export interface Trader {
  address: string;
  label: string | null;
  realized_pnl_usd: string | null;
  unrealized_pnl_usd: string | null;
  token_balance: string | null;
  total_buy_usd: string | null;
  total_sell_usd: string | null;
}

/** Biggest current holders among traders, with their PnL (tokens created after Sep 2023). */
export async function getTopTraders(token: string): Promise<Trader[]> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{ data: { attributes: { traders: Trader[] } } }>(
    `/onchain/networks/solana/tokens/${token}/top_traders`,
    { traders: 20, sort: "token_balance_desc" },
  );
  return r.data.attributes.traders ?? [];
}

export interface TrendingPool {
  pool: string;
  name: string;
  token: string;
  symbol: string;
  image: string | null;
  reserveUsd: number;
  fdvUsd: number;
  change24h: number | null;
  createdAt: string | null;
}

export async function getTrendingSolanaPools(): Promise<TrendingPool[]> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{
    data: { attributes: { address: string; name: string; reserve_in_usd: string | null; fdv_usd: string | null; market_cap_usd: string | null; price_change_percentage: Record<string, string | null>; pool_created_at: string | null }; relationships: { base_token: { data: { id: string } } } }[];
    included?: { id: string; attributes: { address: string; symbol: string; image_url: string | null } }[];
  }>(`/onchain/networks/solana/trending_pools`, { duration: "6h", include: "base_token" });
  const tokens = new Map((r.included ?? []).map((t) => [t.id, t.attributes]));
  return r.data.map(({ attributes: a, relationships }) => {
    const t = tokens.get(relationships.base_token.data.id);
    return {
      pool: a.address,
      name: a.name,
      token: t?.address ?? relationships.base_token.data.id.replace(/^solana_/, ""),
      symbol: t?.symbol ?? a.name.split(" / ")[0],
      image: t?.image_url ?? null,
      reserveUsd: Number(a.reserve_in_usd ?? 0),
      fdvUsd: Number(a.market_cap_usd ?? a.fdv_usd ?? 0),
      change24h: a.price_change_percentage?.h24 == null ? null : Number(a.price_change_percentage.h24),
      createdAt: a.pool_created_at,
    };
  });
}

/** The wallet's least valuable holdings: dust and dead tokens. */
export async function getDustBalances(wallet: string) {
  "use cache";
  cacheLife("hours");
  const r = await cg<BalancesResponse>(`/onchain/wallets/${wallet}/balances`, {
    networks: "solana",
    sort: "value_usd_asc",
    token_type: "non_native",
    per_page: 100,
  });
  return r.data.attributes.balances;
}

export interface Transfer {
  direction: "in" | "out";
  token_address: string;
  amount: string | null;
  block_timestamp: string;
  from_address: string;
  to_address: string;
  symbol: string;
  tx_hash: string;
}

/** Token transfers in and out of a wallet over the last 30 days (up to 600). Native SOL isn't included yet. */
export async function getWalletTransfers(wallet: string): Promise<Transfer[]> {
  "use cache";
  cacheLife("hours");
  const to = Math.floor(Date.now() / 1000);
  const from = to - 30 * 24 * 3600;
  const out: Transfer[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 2; page++) {
    const params: Record<string, string | number> = { from, to, per_page: 300 };
    if (cursor) params.cursor = cursor;
    const r: { data: { attributes: Transfer }[]; meta?: { next_cursor: string | null } } = await cg(
      `/onchain/networks/solana/wallets/${wallet}/transfers`,
      params,
    );
    out.push(...r.data.map((d) => d.attributes));
    cursor = r.meta?.next_cursor ?? null;
    if (!cursor) break;
  }
  return out;
}

export interface PoolTrade {
  kind: "buy" | "sell";
  volume_in_usd: string;
  tx_from_address: string;
  block_timestamp: string;
}

/** The last 24h of trades in a pool (up to 300), optionally above a size. */
export async function getPoolTrades(pool: string, minUsd = 0): Promise<PoolTrade[]> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{ data: { attributes: PoolTrade }[] }>(`/onchain/networks/solana/pools/${pool}/trades`, {
    trade_volume_in_usd_greater_than: minUsd,
  });
  return r.data.map((d) => d.attributes);
}

/** 24h buy and sell volume for a pool. */
export async function getPoolFlow(pool: string): Promise<{ buyUsd24h: number; sellUsd24h: number }> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{ data: { attributes: { buy_volume_usd?: Record<string, string>; sell_volume_usd?: Record<string, string> } } }>(
    `/onchain/networks/solana/pools/${pool}`,
    { include_volume_breakdown: "true" },
  );
  return {
    buyUsd24h: Number(r.data.attributes.buy_volume_usd?.h24 ?? 0),
    sellUsd24h: Number(r.data.attributes.sell_volume_usd?.h24 ?? 0),
  };
}

/** USD prices for up to 100 Solana mints. */
export async function getTokenPrices(mints: string[]): Promise<Record<string, number>> {
  "use cache";
  cacheLife("hours");
  if (mints.length === 0) return {};
  const r = await cg<{ data: { attributes: { token_prices: Record<string, string | null> } } }>(
    `/onchain/simple/networks/solana/token_price/${mints.slice(0, 100).join(",")}`,
  );
  return Object.fromEntries(Object.entries(r.data.attributes.token_prices).map(([k, v]) => [k, Number(v ?? 0)]));
}

export interface PoolLive {
  address: string;
  name: string;
  reserveUsd: number;
  baseMint: string | null;
  baseSymbol: string | null;
}

/** A pool's current liquidity, uncached: used to open and settle drain markets. */
export async function getPoolLive(pool: string): Promise<PoolLive> {
  const r = await cg<{
    data: { attributes: { address: string; name: string; reserve_in_usd: string | null }; relationships?: { base_token?: { data?: { id: string } } } };
    included?: { id: string; attributes: { address: string; symbol: string } }[];
  }>(`/onchain/networks/solana/pools/${pool}`, { include: "base_token" });
  const baseId = r.data.relationships?.base_token?.data?.id;
  const base = r.included?.find((i) => i.id === baseId);
  return {
    address: r.data.attributes.address,
    name: r.data.attributes.name,
    reserveUsd: Number(r.data.attributes.reserve_in_usd ?? 0),
    baseMint: base?.attributes.address ?? null,
    baseSymbol: base?.attributes.symbol ?? null,
  };
}

/** Cached view of a pool for display (name and liquidity, refreshed every few minutes). */
export async function getPoolSnapshot(pool: string): Promise<PoolLive> {
  "use cache";
  cacheLife("hours");
  return getPoolLive(pool);
}

/** 15-minute USD candles for a pool, oldest first: [unix seconds, open, high, low, close, volume]. */
export async function getPoolCandles(pool: string, limit = 300): Promise<number[][]> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{ data: { attributes: { ohlcv_list: number[][] } } }>(`/onchain/networks/solana/pools/${pool}/ohlcv/minute`, {
    aggregate: 15,
    limit,
    currency: "usd",
  });
  return [...(r.data.attributes.ohlcv_list ?? [])].sort((a, b) => a[0] - b[0]);
}

/** Pool name, creation time and current liquidity, cached for replays. */
export async function getPoolInfo(pool: string): Promise<{ name: string; createdAt: string; reserveUsd: number; dex: string }> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{ data: { attributes: { name: string; pool_created_at: string; reserve_in_usd: string | null }; relationships?: { dex?: { data?: { id: string } } } } }>(
    `/onchain/networks/solana/pools/${pool}`,
  );
  return {
    name: r.data.attributes.name,
    createdAt: r.data.attributes.pool_created_at,
    reserveUsd: Number(r.data.attributes.reserve_in_usd ?? 0),
    dex: r.data.relationships?.dex?.data?.id ?? "",
  };
}

export interface DexPool {
  pool: string;
  name: string;
  dex: string;
  mint: string;
  reserveUsd: number;
  createdAt: string;
  priceChange24h: number;
}

/** A DEX's busiest Solana pools by 24h volume. */
export async function getDexPools(dex: string, page = 1): Promise<DexPool[]> {
  "use cache";
  cacheLife("hours");
  const r = await cg<{
    data: {
      attributes: { address: string; name: string; reserve_in_usd: string | null; pool_created_at: string; price_change_percentage?: { h24?: string } };
      relationships?: { base_token?: { data?: { id: string } } };
    }[];
  }>(`/onchain/networks/solana/dexes/${dex}/pools`, { sort: "h24_volume_usd_desc", page });
  return (r.data ?? []).map(({ attributes: a, relationships: rel }) => ({
    pool: a.address,
    name: a.name,
    dex,
    mint: (rel?.base_token?.data?.id ?? "").replace(/^solana_/, ""),
    reserveUsd: Number(a.reserve_in_usd ?? 0),
    createdAt: a.pool_created_at,
    priceChange24h: Number(a.price_change_percentage?.h24 ?? 0),
  }));
}
