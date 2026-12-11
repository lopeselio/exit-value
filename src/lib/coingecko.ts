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
