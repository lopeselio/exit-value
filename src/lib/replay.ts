import "server-only";
import { getLiquidityEvents, getPoolCandles, getPoolInfo } from "./coingecko";

/**
 * Replays a pool that was drained, using only CoinGecko data: liquidity add/remove events and
 * 15-minute candles. At each moment it applies the same rule Drain watch uses on live wallets
 * (net liquidity pulled within 24 hours above 10% of the pool), to show when the warning would have fired.
 *
 * Liquidity before each removal is measured as the pool's liquidity now plus everything withdrawn
 * after that moment. It ignores the effect of swaps on reserves, so it's an estimate of the pool's size.
 */

export const PULL_RULE = 0.1; // Drain watch: net liquidity pulled in 24h above 10% of the pool
const DAY = 86_400;

export interface ReplayEvent {
  t: number; // unix seconds
  kind: "add" | "remove";
  usd: number;
  tx: string;
  liquidityBefore: number;
  liquidityAfter: number;
}

export interface Replay {
  pool: string;
  name: string;
  dex: string;
  createdAt: number;
  events: ReplayEvent[];
  candles: { t: number; close: number; volume: number }[];
  firedAt: number | null; // when Drain watch would have flagged the pool
  firedPct: number | null; // share of the pool pulled by then
  emptiedAt: number | null; // when the pool fell under 5% of its peak liquidity
  warningSec: number | null;
  priceAtFire: number | null;
  priceBeforeEmpty: number | null;
  volumeAfterWarning: number;
  pulledUsd: number;
}

export async function loadReplay(pool: string): Promise<Replay | null> {
  const [info, raw, candlesRaw] = await Promise.all([
    getPoolInfo(pool),
    getLiquidityEvents(pool),
    getPoolCandles(pool),
  ]);
  if (!raw || raw.length === 0) return null;

  const asc = raw
    .map((e) => ({ t: Math.floor(new Date(e.at).getTime() / 1000), kind: e.kind, usd: e.volumeUsd, tx: e.tx }))
    .sort((a, b) => a.t - b.t);

  // Walk backwards from today's liquidity: before an event, the pool held what it holds now plus what left later.
  const events: ReplayEvent[] = new Array(asc.length);
  let after = info.reserveUsd;
  for (let i = asc.length - 1; i >= 0; i--) {
    const e = asc[i];
    const before = Math.max(0, e.kind === "remove" ? after + e.usd : after - e.usd);
    events[i] = { ...e, liquidityBefore: before, liquidityAfter: after };
    after = before;
  }

  const peak = Math.max(...events.map((e) => e.liquidityBefore), info.reserveUsd);
  let firedAt: number | null = null;
  let firedPct: number | null = null;
  for (const e of events) {
    if (e.kind !== "remove") continue;
    const windowEvents = events.filter((x) => x.t <= e.t && x.t > e.t - DAY);
    const net = windowEvents.reduce((s, x) => s + (x.kind === "remove" ? x.usd : -x.usd), 0);
    const base = windowEvents[0].liquidityBefore;
    if (base > 0 && net / base > PULL_RULE) {
      firedAt = e.t;
      firedPct = net / base;
      break;
    }
  }
  const emptied = events.find((e) => e.kind === "remove" && e.liquidityAfter < 0.05 * peak);
  const emptiedAt = emptied?.t ?? null;

  // Prices after the pool is emptied mean nothing (there's nothing left to sell into), so the chart stops there.
  const end = emptiedAt ?? Infinity;
  const candles = candlesRaw.filter((c) => c[0] + 900 <= end).map((c) => ({ t: c[0], close: c[4], volume: c[5] }));
  const priceAt = (t: number) => [...candles].reverse().find((c) => c.t <= t)?.close ?? null;

  return {
    pool,
    name: info.name,
    dex: info.dex,
    createdAt: Math.floor(new Date(info.createdAt).getTime() / 1000),
    events,
    candles,
    firedAt,
    firedPct,
    emptiedAt,
    warningSec: firedAt != null && emptiedAt != null && emptiedAt > firedAt ? emptiedAt - firedAt : null,
    priceAtFire: firedAt != null ? priceAt(firedAt) : null,
    priceBeforeEmpty: emptiedAt != null ? priceAt(emptiedAt - 1) : null,
    volumeAfterWarning: firedAt != null ? candles.filter((c) => c.t >= firedAt && c.t < end).reduce((s, c) => s + c.volume, 0) : 0,
    pulledUsd: events.filter((e) => e.kind === "remove").reduce((s, e) => s + e.usd, 0),
  };
}

/** Pools drained in steps during 13–14 Dec 2026, found with CoinGecko liquidity events. */
export const FEATURED = [
  "281raahnsAyMt6rRykpx7VZG2dKbGXEM8hBmUFd3tR7Z", // USQR / SOL
  "4pQNv4Ud1aRKdHBZd1FktFyoLvNCJ8Srprrir4LWFW1b", // Starknet / SOL
  "84yapAoL2DbRuPiHfVJkDtihA62T4Z9PaajbNUFJ86wi", // CURSE / SOL
  "6VHNzjNfXq5bwXxAxTwHLC1VHkYNrEBib4g2nWjZfjwk", // PRINTER / SOL
];
