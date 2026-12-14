import "server-only";
import { getPoolTrades, getTokenPools, getTopHolders } from "./coingecko";
import { STABLES } from "./exit";
import { loadReport } from "./report";

/**
 * Holder exit alerts: for the tokens a wallet holds, which of the top holders sold in the last 24 hours,
 * from CoinGecko top holders and the main pool's trades. These are the sellers ahead of you in the exit queue.
 */

export interface HolderSell {
  mint: string;
  symbol: string;
  rank: number;
  holder: string;
  holderPct: number; // share of supply they still hold
  soldUsd: number;
  sells: number;
  lastAt: string;
  yourUsd: number;
}

export async function loadHolderSells(wallet: string): Promise<{ checked: string[]; sells: HolderSell[] }> {
  const report = await loadReport(wallet, { quotes: false });
  const held = report.positions
    .filter((p) => !p.native && !STABLES.has(p.address) && p.markUsd >= 50)
    .sort((a, b) => b.markUsd - a.markUsd)
    .slice(0, 6);

  const perToken = await Promise.all(
    held.map(async (p) => {
      const [holders, pools] = await Promise.all([getTopHolders(p.address, 40).catch(() => []), getTokenPools(p.address).catch(() => [])]);
      if (!pools[0] || holders.length === 0) return [];
      const trades = await getPoolTrades(pools[0].address, 100).catch(() => []);
      const top = new Map(holders.filter((h) => h.address !== wallet).map((h) => [h.address, h]));
      const by = new Map<string, HolderSell>();
      for (const t of trades) {
        if (t.kind !== "sell") continue;
        const h = top.get(t.tx_from_address);
        if (!h) continue;
        const cur = by.get(h.address) ?? {
          mint: p.address, symbol: p.symbol, rank: h.rank, holder: h.address, holderPct: Number(h.percentage) / 100,
          soldUsd: 0, sells: 0, lastAt: t.block_timestamp, yourUsd: p.markUsd,
        };
        cur.soldUsd += Number(t.volume_in_usd);
        cur.sells += 1;
        if (t.block_timestamp > cur.lastAt) cur.lastAt = t.block_timestamp;
        by.set(h.address, cur);
      }
      return [...by.values()];
    }),
  );
  return { checked: held.map((p) => p.symbol), sells: perToken.flat().sort((a, b) => (b.lastAt > a.lastAt ? 1 : -1)) };
}
