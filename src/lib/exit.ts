/**
 * Exit model.
 *
 * Each token's liquidity across all its pools (total_reserve_in_usd) is treated as one
 * 50/50 constant-product pool: the token side holds R/2 and the quote side holds R/2.
 * Selling tokens worth V at the mark price returns  out = (R/2)·V / (R/2 + V)  minus fees.
 *
 * Splitting an order optimally across several x·y=k pools at the same price behaves like
 * one pool with their combined reserves, so the aggregate reserve is a fair first estimate.
 * Concentrated-liquidity pools can be deeper near the price and shallower further out;
 * this is a model, not a quote.
 */

export const FEE = 0.003; // typical AMM fee
export const STABLES = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

export type Tier = "liquid" | "thin" | "trapped" | "unpriced";

export function exitValue(markUsd: number, reserveUsd: number): number {
  if (markUsd <= 0 || reserveUsd <= 0) return 0;
  const side = reserveUsd / 2;
  return ((side * markUsd) / (side + markUsd)) * (1 - FEE);
}

/** Largest sale (USD at mark) that stays within `maxImpact` price impact (fees excluded). */
export function maxSellWithin(reserveUsd: number, maxImpact = 0.02): number {
  // impact = V / (R/2 + V)  ->  V = impact·(R/2) / (1 - impact)
  return (maxImpact * (reserveUsd / 2)) / (1 - maxImpact);
}

export function tierFor(haircut: number, priced: boolean): Tier {
  if (!priced) return "unpriced";
  if (haircut < 0.05) return "liquid";
  if (haircut < 0.5) return "thin";
  return "trapped";
}

export interface Position {
  address: string;
  symbol: string;
  name: string;
  native: boolean;
  balance: number;
  markUsd: number;
  reserveUsd: number;
  exitUsd: number;
  haircut: number; // 0..1, share of mark value lost on exit
  maxCleanSellUsd: number;
  change24h: number | null;
  unrealizedAtMark: number | null;
  unrealizedAtExit: number | null;
  tier: Tier;
}

export interface Report {
  wallet: string;
  markTotal: number;
  exitTotal: number;
  haircut: number;
  trappedUsd: number;
  positions: Position[];
  holdingsShown: number;
  holdingsTotal: number;
  realizedPnl: number | null;
}

const num = (v: string | null | undefined) => (v == null || v === "" ? NaN : Number(v));

export function buildPosition(
  b: {
    address: string; symbol: string; name: string; token_type: string; decimals: number;
    balance_raw: string; balance: string | null; value_usd: string | null;
    total_reserve_in_usd: string | null; h24_price_change_percentage: string | null;
  },
  pnl?: { unrealized_pnl_usd: string | null },
): Position {
  const balance = Number.isFinite(num(b.balance)) ? num(b.balance) : Number(b.balance_raw) / 10 ** b.decimals;
  const mark = num(b.value_usd);
  const reserve = num(b.total_reserve_in_usd);
  const priced = Number.isFinite(mark) && mark > 0;
  const markUsd = priced ? mark : 0;
  const reserveUsd = Number.isFinite(reserve) ? reserve : 0;
  const stable = STABLES.has(b.address);
  const exitUsd = stable ? markUsd * (1 - FEE) : exitValue(markUsd, reserveUsd);
  const haircut = markUsd > 0 ? 1 - exitUsd / markUsd : 0;
  const u = num(pnl?.unrealized_pnl_usd);
  const unrealizedAtMark = stable || !Number.isFinite(u) ? null : u;

  return {
    address: b.address,
    symbol: b.symbol,
    name: b.name,
    native: b.token_type === "native",
    balance,
    markUsd,
    reserveUsd,
    exitUsd,
    haircut,
    maxCleanSellUsd: maxSellWithin(reserveUsd),
    change24h: Number.isFinite(num(b.h24_price_change_percentage)) ? num(b.h24_price_change_percentage) : null,
    unrealizedAtMark,
    unrealizedAtExit: unrealizedAtMark == null ? null : unrealizedAtMark - (markUsd - exitUsd),
    tier: tierFor(haircut, priced),
  };
}

export function summarize(wallet: string, positions: Position[], holdingsTotal: number, realizedPnl: number | null): Report {
  const markTotal = positions.reduce((s, p) => s + p.markUsd, 0);
  const exitTotal = positions.reduce((s, p) => s + p.exitUsd, 0);
  const trappedUsd = positions.filter((p) => p.tier === "trapped").reduce((s, p) => s + p.markUsd, 0);
  return {
    wallet,
    markTotal,
    exitTotal,
    haircut: markTotal > 0 ? 1 - exitTotal / markTotal : 0,
    trappedUsd,
    positions: [...positions].sort((a, b) => b.markUsd - a.markUsd),
    holdingsShown: positions.length,
    holdingsTotal,
    realizedPnl,
  };
}
