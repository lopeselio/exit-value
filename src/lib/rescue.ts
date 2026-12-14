import "server-only";
import { getPoolFlow, getTokenPools } from "./coingecko";
import { exitPlan, exitValue, STABLES, type Position } from "./exit";
import { loadReport } from "./report";

/**
 * Whole-wallet rescue plan: for every position that loses money on the way out, compare dumping it now with selling it
 * in chunks the pools can absorb, at a pace buyers can take. The difference is what patience recovers.
 */

export interface RescueRow {
  p: Position;
  dumpUsd: number; // sell everything now (live quote where we have one)
  planUsd: number; // sell in clean chunks, letting buyers refill the pool between them
  chunkUsd: number;
  chunks: number;
  days: number;
}

export interface Rescue {
  wallet: string;
  rows: RescueRow[];
  markUsd: number;
  dumpUsd: number;
  planUsd: number;
}

export async function loadRescue(wallet: string): Promise<Rescue> {
  const report = await loadReport(wallet);
  const stuck = report.positions
    .filter((p) => !p.native && !STABLES.has(p.address) && p.markUsd >= 20 && p.depthUsd > 0 && (p.tier === "thin" || p.tier === "trapped"))
    .sort((a, b) => b.markUsd - b.exitUsd - (a.markUsd - a.exitUsd))
    .slice(0, 10);

  const rows = await Promise.all(
    stuck.map(async (p): Promise<RescueRow> => {
      const pools = await getTokenPools(p.address).catch(() => []);
      const flows = await Promise.all(pools.slice(0, 3).map((x) => getPoolFlow(x.address).catch(() => ({ buyUsd24h: 0, sellUsd24h: 0 }))));
      const plan = exitPlan(p.markUsd, p.depthUsd, flows.reduce((s, f) => s + f.buyUsd24h, 0));
      const chunk = Math.min(plan.chunkUsd, p.markUsd);
      // Each chunk pays the impact of one clean-sized sale, assuming buyers refill the pool between chunks.
      const planUsd = Number.isFinite(plan.days) ? Math.max(p.exitUsd, p.markUsd * (exitValue(chunk, p.depthUsd) / chunk)) : p.exitUsd;
      return { p, dumpUsd: p.exitUsd, planUsd, chunkUsd: chunk, chunks: plan.chunks, days: plan.days };
    }),
  );

  return {
    wallet,
    rows,
    markUsd: rows.reduce((s, r) => s + r.p.markUsd, 0),
    dumpUsd: rows.reduce((s, r) => s + r.dumpUsd, 0),
    planUsd: rows.reduce((s, r) => s + r.planUsd, 0),
  };
}
