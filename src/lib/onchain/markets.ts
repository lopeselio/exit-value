import "server-only";
import { getPoolLive } from "../coingecko";
import { createMarket, listMarkets, resolveMarket, type DrainMarket } from "./program";

export const THRESHOLDS = [1_000, 2_500, 5_000]; // 10%, 25%, 50%
export const DURATIONS = [3_600, 6 * 3_600, 24 * 3_600];
const MIN_LIQUIDITY_USD = 1_000;

/** Open a drain market on a pool, attesting its current CoinGecko liquidity. One open market per pool and threshold. */
export async function openMarket(pool: string, thresholdBps: number, durationSecs: number) {
  if (!THRESHOLDS.includes(thresholdBps) || !DURATIONS.includes(durationSecs)) throw new Error("Pick one of the offered thresholds and durations.");
  const existing = (await listMarkets()).find((m) => m.pool === pool && m.thresholdBps === thresholdBps && m.outcome === "open");
  if (existing) return { id: existing.id, existing: true as const };
  const live = await getPoolLive(pool);
  if (!live.baseMint) throw new Error("Couldn't identify this pool's token.");
  if (live.reserveUsd < MIN_LIQUIDITY_USD) throw new Error("This pool has under $1,000 of liquidity.");
  const r = await createMarket(live.address, live.baseMint, thresholdBps, live.reserveUsd, durationSecs);
  return { ...r, existing: false as const };
}

export interface Settlement {
  id: number;
  outcome: "drained" | "held";
  endLiquidityUsd: number;
  signature: string;
}

/**
 * Settle every market that's due: YES as soon as CoinGecko shows the pool below the drain line,
 * NO once the deadline passes with the pool above it. Deterministic from public data, so anyone may trigger it.
 */
export async function resolveDue(markets?: DrainMarket[]): Promise<Settlement[]> {
  const now = Date.now() / 1000;
  const open = (markets ?? (await listMarkets())).filter((m) => m.outcome === "open");
  const out: Settlement[] = [];
  for (const m of open) {
    const live = await getPoolLive(m.pool).catch(() => null);
    if (!live) continue;
    const floor = (m.startLiquidityUsd * (10_000 - m.thresholdBps)) / 10_000;
    const drained = live.reserveUsd <= floor;
    if (!drained && now < m.endTs) continue;
    try {
      const signature = await resolveMarket(m.id, live.reserveUsd);
      out.push({ id: m.id, outcome: drained ? "drained" : "held", endLiquidityUsd: live.reserveUsd, signature });
    } catch {
      // someone else settled it first, or the RPC hiccuped; next pass retries
    }
  }
  return out;
}
