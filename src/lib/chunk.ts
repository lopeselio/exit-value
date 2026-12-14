import "server-only";
import { exitValue, maxSellWithin } from "./exit";
import { buildSell, usdToRaw } from "./orders";
import { getHoldingRaw } from "./solana";
import { loadStockExits } from "./stocks";
import { loadTokenReport } from "./token";

export interface Chunk {
  transaction: string; // unsigned, base64
  symbol: string;
  sellUsd: number;
  outUsd: number;
  lossPct: number;
  chunkUsd: number;
  into?: { symbol: string; mint: string; units: number; sellBackLossPct: number; cleanChunkUsd: number };
}

/** A user-facing failure (bad input, nothing to sell, no route), as opposed to an outage. */
export class ChunkError extends Error {}

/**
 * Build an unsigned Jupiter swap that sells one safe chunk (under 2% price impact) of `mint` from `user`'s wallet,
 * into USDC or into a tokenized stock when `into` is a stock mint. Shared by the app and the MCP tools.
 */
export async function buildChunk(user: string, mint: string, usd?: number, into?: string): Promise<Chunk> {
  const stock = into ? (await loadStockExits().catch(() => [])).find((s) => s.mint === into) : undefined;
  if (into && !stock) throw new ChunkError("That isn't a tokenized stock we can price.");

  const t = await loadTokenReport(mint).catch(() => null);
  if (!t || !(t.priceUsd > 0)) throw new ChunkError("Couldn't price this token.");

  const held = await getHoldingRaw(user, mint).catch(() => BigInt(0));
  if (held === BigInt(0)) throw new ChunkError(`This wallet holds no ${t.symbol}.`);

  const chunk = Math.max(1, maxSellWithin(t.depthUsd));
  const want = Math.min(Number(usd) || chunk, chunk);
  const raw = usdToRaw(want, t.priceUsd, t.decimals, held);
  const sellUsd = (Number(raw) / 10 ** t.decimals) * t.priceUsd;
  const sell = await buildSell(user, mint, raw, stock && { mint: stock.mint, decimals: stock.decimals, priceUsd: stock.priceUsd }).catch((e: Error) => {
    throw new ChunkError(e.message);
  });
  return {
    transaction: sell.transaction,
    symbol: t.symbol,
    sellUsd,
    outUsd: sell.outUsd,
    lossPct: Math.max(0, 1 - sell.outUsd / sellUsd),
    chunkUsd: chunk,
    into: stock && {
      symbol: stock.symbol,
      mint: stock.mint,
      units: sell.outUnits,
      // The way back: what selling this stock position on Solana later would lose, from its pool liquidity.
      sellBackLossPct: sell.outUsd > 0 ? Math.max(0, 1 - exitValue(sell.outUsd, stock.liquidityUsd) / sell.outUsd) : 0,
      cleanChunkUsd: stock.cleanChunkUsd,
    },
  };
}
