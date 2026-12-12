import "server-only";
import { getPoolFlow, getPoolTrades, type Holder, type PoolSummary } from "./coingecko";

export interface ExitFlow {
  pool: string;
  buyUsd24h: number;
  sellUsd24h: number;
  bigSells: { address: string; usd: number; at: string; holderRank: number | null }[];
  bigBuys: number;
  sellers: number;
  buyers: number;
  holdersSelling: { rank: number; address: string; usd: number }[];
}

/** Who's heading for the exit: big trades in the main pool, and whether top holders are among the sellers. */
export async function loadExitFlow(pools: PoolSummary[], holders: Holder[]): Promise<ExitFlow | null> {
  const main = pools[0];
  if (!main) return null;
  const [trades, flows] = await Promise.all([
    getPoolTrades(main.address, 100).catch(() => []),
    Promise.all(pools.slice(0, 3).map((p) => getPoolFlow(p.address).catch(() => ({ buyUsd24h: 0, sellUsd24h: 0 })))),
  ]);
  const rank = new Map(holders.map((h) => [h.address, h.rank]));
  const sells = trades.filter((t) => t.kind === "sell");
  const buys = trades.filter((t) => t.kind === "buy");

  const bySeller = new Map<string, number>();
  for (const t of sells) bySeller.set(t.tx_from_address, (bySeller.get(t.tx_from_address) ?? 0) + Number(t.volume_in_usd));

  return {
    pool: main.address,
    buyUsd24h: flows.reduce((s, f) => s + f.buyUsd24h, 0),
    sellUsd24h: flows.reduce((s, f) => s + f.sellUsd24h, 0),
    bigSells: sells
      .map((t) => ({ address: t.tx_from_address, usd: Number(t.volume_in_usd), at: t.block_timestamp, holderRank: rank.get(t.tx_from_address) ?? null }))
      .sort((a, b) => b.usd - a.usd)
      .slice(0, 6),
    bigBuys: buys.length,
    sellers: bySeller.size,
    buyers: new Set(buys.map((t) => t.tx_from_address)).size,
    holdersSelling: [...bySeller.entries()]
      .filter(([a]) => rank.has(a))
      .map(([address, usd]) => ({ address, usd, rank: rank.get(address)! }))
      .sort((a, b) => a.rank - b.rank),
  };
}
