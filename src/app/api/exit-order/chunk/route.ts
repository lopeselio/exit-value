import { exitValue, maxSellWithin } from "@/lib/exit";
import { buildSell, usdToRaw } from "@/lib/orders";
import { isSolanaAddress } from "@/lib/report";
import { getHoldingRaw } from "@/lib/solana";
import { loadStockExits } from "@/lib/stocks";
import { loadTokenReport } from "@/lib/token";

/**
 * Build an unsigned Jupiter swap that sells one safe chunk (under 2% price impact) into USDC, or into a
 * tokenized stock when `into` is a stock mint. Works for Token-2022 tokens, which Jupiter recurring orders
 * don't support. The user signs it in their own wallet.
 */
export async function POST(req: Request) {
  const { user, mint, usd, into } = (await req.json().catch(() => ({}))) as { user?: string; mint?: string; usd?: number; into?: string };
  if (!user || !mint || !isSolanaAddress(user) || !isSolanaAddress(mint) || (into && !isSolanaAddress(into))) {
    return Response.json({ error: "Bad wallet or token address." }, { status: 400 });
  }

  const stock = into ? (await loadStockExits().catch(() => [])).find((s) => s.mint === into) : undefined;
  if (into && !stock) return Response.json({ error: "That isn't a tokenized stock we can price." }, { status: 400 });

  const t = await loadTokenReport(mint).catch(() => null);
  if (!t || !(t.priceUsd > 0)) return Response.json({ error: "Couldn't price this token." }, { status: 400 });

  const held = await getHoldingRaw(user, mint).catch(() => BigInt(0));
  if (held === BigInt(0)) return Response.json({ error: `This wallet holds no ${t.symbol}.` }, { status: 400 });

  const chunk = Math.max(1, maxSellWithin(t.depthUsd));
  const want = Math.min(Number(usd) || chunk, chunk);
  const raw = usdToRaw(want, t.priceUsd, t.decimals, held);
  const sellUsd = (Number(raw) / 10 ** t.decimals) * t.priceUsd;
  try {
    const sell = await buildSell(user, mint, raw, stock && { mint: stock.mint, decimals: stock.decimals, priceUsd: stock.priceUsd });
    return Response.json({
      transaction: sell.transaction,
      symbol: t.symbol,
      sellUsd,
      outUsd: sell.outUsd,
      lossPct: Math.max(0, 1 - sell.outUsd / sellUsd),
      chunkUsd: chunk,
      into: stock && {
        symbol: stock.symbol,
        units: sell.outUnits,
        // The way back: what selling this stock position on Solana later would lose, from its pool liquidity.
        sellBackLossPct: sell.outUsd > 0 ? Math.max(0, 1 - exitValue(sell.outUsd, stock.liquidityUsd) / sell.outUsd) : 0,
        cleanChunkUsd: stock.cleanChunkUsd,
      },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
