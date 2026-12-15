import "server-only";
import { cacheLife } from "next/cache";
import { getDexPools, getLiquidityEvents, type DexPool } from "./coingecko";
import { PULL_RULE } from "./replay";

/**
 * Live drains: the same Drain watch rule as the replay (net liquidity pulled within 24 hours above 10% of the pool),
 * run right now over the busiest pools on the Solana DEXes where CoinGecko tracks liquidity events.
 */

const DEXES = ["pumpswap", "meteora-damm-v2"];
const PAGES = 2;
const DAY = 86_400;
const MIN_POOL_USD = 5_000; // ignore pools too small to matter
const MIN_PULL_USD = 1_000;
const MAX_EVENT_USD = 20_000_000;

export interface Drain extends DexPool {
  status: "draining" | "emptied";
  pulledUsd: number; // net pulled in the last 24h
  pulledPct: number; // share of the pool at the start of the window
  pulls: number;
  firstPullAt: number;
  lastPullAt: number;
  liquidityThenUsd: number;
}

export interface DrainScan {
  scannedAt: number;
  scanned: number;
  drains: Drain[];
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

function assess(p: DexPool, events: { kind: "add" | "remove"; volumeUsd: number; at: string }[], now: number): Drain | null {
  const recent = events
    .map((e) => ({ t: Math.floor(new Date(e.at).getTime() / 1000), kind: e.kind, usd: e.volumeUsd }))
    .filter((e) => e.t > now - DAY)
    // The last withdrawal from an emptied pool is sometimes valued at a broken price (hundreds of millions of dollars).
    .filter((e) => e.usd < MAX_EVENT_USD)
    .sort((a, b) => a.t - b.t);
  const removes = recent.filter((e) => e.kind === "remove" && e.usd >= 100);
  if (removes.length === 0) return null;

  const net = recent.reduce((s, e) => s + (e.kind === "remove" ? e.usd : -e.usd), 0);
  // Pool size 24h ago: what it holds now plus what left since (swaps ignored, as in the replay).
  const then = Math.max(p.reserveUsd + net, 0);
  if (then < MIN_POOL_USD || net < MIN_PULL_USD || net / then <= PULL_RULE) return null;

  return {
    ...p,
    status: p.reserveUsd < 0.05 * then ? "emptied" : "draining",
    pulledUsd: net,
    pulledPct: net / then,
    pulls: removes.length,
    firstPullAt: removes[0].t,
    lastPullAt: removes[removes.length - 1].t,
    liquidityThenUsd: then,
  };
}

export async function scanDrains(): Promise<DrainScan> {
  "use cache";
  cacheLife("hours"); // ~80 CoinGecko calls per scan, so refresh at most hourly
  const lists = await Promise.all(DEXES.flatMap((d) => Array.from({ length: PAGES }, (_, i) => getDexPools(d, i + 1).catch(() => []))));
  const seen = new Set<string>();
  const pools = lists.flat().filter((p) => !seen.has(p.pool) && seen.add(p.pool));
  // No pools means CoinGecko failed: throw so an empty scan is never cached as "nothing draining".
  if (pools.length === 0) throw new Error("No pools from CoinGecko");
  const now = Math.floor(Date.now() / 1000);
  const found = await mapLimit(pools, 8, async (p) => {
    const ev = await getLiquidityEvents(p.pool).catch(() => null);
    return ev ? assess(p, ev, now) : null;
  });
  if (found.every((d) => d === null) && pools.length > 0) {
    const anyRead = await getLiquidityEvents(pools[0].pool).then(() => true, () => false);
    if (!anyRead) throw new Error("Liquidity events unavailable from CoinGecko");
  }
  const drains = found
    .filter((d): d is Drain => d != null)
    .sort((a, b) =>
      a.status !== b.status ? (a.status === "draining" ? -1 : 1) : a.status === "draining" ? b.pulledPct - a.pulledPct : b.pulledUsd - a.pulledUsd,
    );
  return { scannedAt: now, scanned: pools.length, drains };
}
