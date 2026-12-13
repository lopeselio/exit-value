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

/**
 * Exit Queue: your exit value if holders ahead of you sell `aheadUsd` (at mark) into the
 * same pool first. Units are USD-at-mark on the token side; the quote side is USD.
 */
export function exitAfter(markUsd: number, reserveUsd: number, aheadUsd: number): number {
  if (markUsd <= 0 || reserveUsd <= 0) return 0;
  const s = reserveUsd / 2;
  const x = s + Math.max(0, aheadUsd); // token side after they sell
  const y = (s * s) / x; // quote side left (x·y = k)
  return ((y * markUsd) / (x + markUsd)) * (1 - FEE);
}

/** Largest sale (USD at mark) that stays within `maxImpact` price impact (fees excluded). */
export function maxSellWithin(reserveUsd: number, maxImpact = 0.02): number {
  // impact = V / (R/2 + V)  ->  V = impact·(R/2) / (1 - impact)
  return (maxImpact * (reserveUsd / 2)) / (1 - maxImpact);
}

/** Inverse of maxSellWithin: the constant-product depth whose 2% chunk equals `chunkUsd`. */
export const depthForChunk = (chunkUsd: number, maxImpact = 0.02) => (2 * chunkUsd * (1 - maxImpact)) / maxImpact;

/**
 * Largest sale that loses at most `maxLoss`, read off a ladder of live quotes (ascending sizes).
 * Interpolates between the last step under the limit and the first step over it.
 */
export function cleanChunkFromLadder(steps: { sizeUsd: number; loss: number }[], maxLoss = 0.02): number | null {
  if (steps.length === 0) return null;
  const firstOver = steps.findIndex((s) => s.loss > maxLoss);
  if (firstOver === -1) return steps[steps.length - 1].sizeUsd; // never crossed: at least the biggest quoted size
  const hi = steps[firstOver];
  const lo = firstOver > 0 ? steps[firstOver - 1] : { sizeUsd: 0, loss: 0 };
  const t = (maxLoss - lo.loss) / Math.max(1e-9, hi.loss - lo.loss);
  return Math.max(1, lo.sizeUsd + Math.max(0, Math.min(1, t)) * (hi.sizeUsd - lo.sizeUsd));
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
  rawAmount: string;
  decimals: number;
  markUsd: number;
  reserveUsd: number; // CoinGecko total reserve across the token's pools
  depthUsd: number; // effective x·y=k depth: reserveUsd, or implied from a live quote
  exitUsd: number;
  modelExitUsd: number;
  source: "model" | "quote" | "no-route";
  route: string[];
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
    rawAmount: b.balance_raw,
    decimals: b.decimals,
    markUsd,
    reserveUsd,
    depthUsd: reserveUsd,
    exitUsd,
    modelExitUsd: exitUsd,
    source: "model",
    route: [],
    haircut,
    maxCleanSellUsd: maxSellWithin(reserveUsd),
    change24h: Number.isFinite(num(b.h24_price_change_percentage)) ? num(b.h24_price_change_percentage) : null,
    unrealizedAtMark,
    unrealizedAtExit: unrealizedAtMark == null ? null : unrealizedAtMark - (markUsd - exitUsd),
    tier: tierFor(haircut, priced),
  };
}

/**
 * Depth implied by a real sale: the x·y=k reserve that would return `outUsd` for `markUsd`.
 * Lets the queue and clean-sell math run on what routers actually find, not on raw reserves.
 */
export function impliedReserve(markUsd: number, outUsd: number): number {
  const out = outUsd / (1 - FEE);
  if (out >= markUsd * 0.9999) return Number.POSITIVE_INFINITY;
  return (2 * out * markUsd) / (markUsd - out);
}

/** Re-price a position with a live sell quote (or mark it unsellable). */
export function applyQuote(p: Position, q: { ok: true; outUsd: number; route: string[] } | { ok: false; reason: string }): Position {
  if (!q.ok && q.reason !== "no-route") return p; // quote service hiccup: keep the model
  const exitUsd = q.ok ? Math.min(q.outUsd, p.markUsd) : 0;
  const haircut = p.markUsd > 0 ? 1 - exitUsd / p.markUsd : 0;
  const depth = q.ok ? Math.min(impliedReserve(p.markUsd, exitUsd), Math.max(p.reserveUsd, 1) * 50) : 0;
  return {
    ...p,
    exitUsd,
    haircut,
    depthUsd: depth,
    maxCleanSellUsd: maxSellWithin(depth),
    source: q.ok ? "quote" : "no-route",
    route: q.ok ? q.route : [],
    unrealizedAtExit: p.unrealizedAtMark == null ? null : p.unrealizedAtMark - (p.markUsd - exitUsd),
    tier: tierFor(haircut, p.markUsd > 0),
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

export type WalletGrade = "A" | "B" | "C" | "D" | "F";
/** A–F by how much of the displayed value survives the exit. */
export function walletGrade(haircut: number): WalletGrade {
  if (haircut < 0.05) return "A";
  if (haircut < 0.15) return "B";
  if (haircut < 0.3) return "C";
  if (haircut < 0.5) return "D";
  return "F";
}

/**
 * Exit plan: how to sell `markUsd` without leaning on the pool.
 * Chunks stay under 2% price impact; daily size follows the execution rule of thumb of
 * not exceeding ~20% of the pool's daily buy volume, so your sells get absorbed by real buyers.
 */
export const PARTICIPATION = 0.2;
export function exitPlan(markUsd: number, depthUsd: number, buyUsd24h: number) {
  const chunkUsd = Math.max(1, maxSellWithin(depthUsd));
  const perDayUsd = buyUsd24h * PARTICIPATION;
  const chunks = Math.ceil(markUsd / chunkUsd);
  const days = perDayUsd > 0 ? markUsd / perDayUsd : Number.POSITIVE_INFINITY;
  return { chunkUsd, chunks, perDayUsd, days };
}

/** Canonical mints for symbols scammers like to copy. A different mint with the same symbol is an impostor. */
const CANONICAL: Record<string, string[]> = {
  SOL: ["So11111111111111111111111111111111111111112", "native"],
  WSOL: ["So11111111111111111111111111111111111111112"],
  USDC: ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"],
  USDT: ["Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"],
  JUP: ["JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"],
  BONK: ["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"],
  WIF: ["EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"],
  JTO: ["jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL"],
  PYTH: ["HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3"],
  RAY: ["4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R"],
};
export function isImpostor(p: Pick<Position, "symbol" | "address" | "native">): boolean {
  if (p.native) return false;
  const real = CANONICAL[p.symbol.toUpperCase().replace(/^\$/, "")];
  return Boolean(real && !real.includes(p.address));
}
