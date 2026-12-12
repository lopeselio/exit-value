import "server-only";
import { connection } from "next/server";
import { getLiquidityEvents, getPoolFlow, getTokenPools, getTopHolders, type PoolSummary } from "./coingecko";
import { exitAfter, exitPlan, STABLES, type Position } from "./exit";

export interface QueueInsight {
  address: string;
  symbol: string;
  markUsd: number;
  exitUsd: number;
  yourRank: number | null; // null = not in the top-N list
  aheadCount: number;
  aheadUsd: number;
  exitAfterTop3: number;
  exitAfterAhead: number;
  shareOfLiquidity: number; // your mark value / pool reserves
  plan: { chunkUsd: number; chunks: number; perDayUsd: number; days: number };
}

export interface DrainInsight {
  address: string;
  symbol: string;
  reserveUsd: number;
  topPool: PoolSummary | null;
  removed24hUsd: number | null; // null = DEX not tracked by liquidity_events
  added24hUsd: number | null;
  sellPressure1h: number | null; // sellers / (buyers + sellers)
  status: "draining" | "watch" | "steady";
  reasons: string[];
}

export interface Insights {
  queue: QueueInsight[];
  drain: DrainInsight[];
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

const DAY = 24 * 60 * 60 * 1000;

export async function loadInsights(wallet: string, positions: Position[]): Promise<Insights> {
  await connection(); // uses the current time, so always render at request time
  const byValue = [...positions].filter((p) => p.markUsd > 0).sort((a, b) => b.markUsd - a.markUsd);
  // Positions where liquidity matters: not stablecoins, not SOL itself.
  const focus = byValue.filter((p) => !STABLES.has(p.address) && !p.native);

  const queueTargets = focus.slice(0, 3);
  const drainTargets = focus.slice(0, 5);

  const [queue, drain] = await Promise.all([
    mapLimit(queueTargets, 3, async (p) => {
      const [holders, pools] = await Promise.all([getTopHolders(p.address, 20).catch(() => []), getTokenPools(p.address).catch(() => [])]);
      const flows = await Promise.all(pools.slice(0, 3).map((x) => getPoolFlow(x.address).catch(() => ({ buyUsd24h: 0, sellUsd24h: 0 }))));
      const plan = exitPlan(p.markUsd, p.depthUsd, flows.reduce((s, f) => s + f.buyUsd24h, 0));
      const me = holders.find((h) => h.address === wallet);
      const others = holders.filter((h) => h.address !== wallet && !h.label);
      const ahead = (me ? others.filter((h) => h.rank < me.rank) : others.filter((h) => Number(h.value ?? 0) > p.markUsd)).slice(0, 10);
      const val = (h: { value: string | null }) => Number(h.value ?? 0);
      const aheadUsd = ahead.reduce((s, h) => s + val(h), 0);
      const top3 = others.slice(0, 3).reduce((s, h) => s + val(h), 0);
      return {
        address: p.address,
        symbol: p.symbol,
        markUsd: p.markUsd,
        exitUsd: p.exitUsd,
        yourRank: me?.rank ?? null,
        aheadCount: ahead.length,
        aheadUsd,
        exitAfterTop3: exitAfter(p.markUsd, p.depthUsd, top3),
        exitAfterAhead: exitAfter(p.markUsd, p.depthUsd, aheadUsd),
        shareOfLiquidity: p.depthUsd > 0 ? p.markUsd / p.depthUsd : 1,
        plan,
      } satisfies QueueInsight;
    }),
    mapLimit(drainTargets, 3, async (p) => {
      const pools = await getTokenPools(p.address).catch(() => []);
      const top = pools[0] ?? null;
      const events = top ? await getLiquidityEvents(top.address).catch(() => null) : null;
      const since = Date.now() - DAY;
      const recent = events?.filter((e) => new Date(e.at).getTime() >= since) ?? null;
      const removed = recent ? recent.filter((e) => e.kind === "remove").reduce((s, e) => s + e.volumeUsd, 0) : null;
      const added = recent ? recent.filter((e) => e.kind === "add").reduce((s, e) => s + e.volumeUsd, 0) : null;
      const traders = top ? top.h1.buyers + top.h1.sellers : 0;
      const sellPressure = traders >= 5 ? top!.h1.sellers / traders : null;

      const reasons: string[] = [];
      let score = 0;
      if (removed != null && p.reserveUsd > 0 && removed - (added ?? 0) > 0.1 * p.reserveUsd) {
        reasons.push(`Net liquidity pulled in 24h: ${Math.round(((removed - (added ?? 0)) / p.reserveUsd) * 100)}% of reserves`);
        score += 2;
      }
      if (sellPressure != null && sellPressure > 0.65) {
        reasons.push(`${Math.round(sellPressure * 100)}% of traders in the last hour were sellers`);
        score += 1;
      }
      if (top?.change1h != null && top.change1h < -15) {
        reasons.push(`Price down ${Math.abs(top.change1h).toFixed(0)}% in the last hour`);
        score += 1;
      }
      if (p.reserveUsd > 0 && p.markUsd / p.reserveUsd > 0.25) {
        const share = p.markUsd / p.reserveUsd;
        reasons.push(share >= 1 ? `Your position is ${share.toFixed(1)}× its total pool liquidity` : `Your position equals ${Math.round(share * 100)}% of its pool liquidity`);
        score += 1;
      }
      if (top && top.lockedPct != null && top.lockedPct < 50) {
        reasons.push(`Only ${top.lockedPct.toFixed(0)}% of the main pool's liquidity is locked`);
        score += 1;
      }
      return {
        address: p.address,
        symbol: p.symbol,
        reserveUsd: p.reserveUsd,
        topPool: top,
        removed24hUsd: removed,
        added24hUsd: added,
        sellPressure1h: sellPressure,
        status: score >= 2 ? "draining" : score === 1 ? "watch" : "steady",
        reasons,
      } satisfies DrainInsight;
    }),
  ]);

  return { queue, drain };
}
