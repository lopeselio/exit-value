import "server-only";
import { cacheLife } from "next/cache";

const BASE_URL = process.env.COINGECKO_BASE_URL ?? "https://pro-api.coingecko.com/api/v3";

export class CoinGeckoError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function cg<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CoinGeckoError(500, "COINGECKO_API_KEY is not set");

  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const res = await fetch(`${BASE_URL}${path}${qs.size ? `?${qs}` : ""}`, {
    headers: { "x-cg-pro-api-key": key, accept: "application/json" },
  });
  if (!res.ok) {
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
  cacheLife("minutes");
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
  cacheLife("minutes");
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
  cacheLife("minutes");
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
  cacheLife("minutes");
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
  cacheLife("minutes");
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
