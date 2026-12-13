import { explorer, publishExitPrice, readExitPrice } from "@/lib/onchain/program";
import { isSolanaAddress } from "@/lib/report";
import { loadTokenReport } from "@/lib/token";

const MIN_REFRESH_SECS = 300;

/** Read a token's on-chain exit price (Solana devnet). */
export async function GET(_req: Request, ctx: RouteContext<"/api/oracle/[mint]">) {
  const { mint } = await ctx.params;
  if (!isSolanaAddress(mint)) return Response.json({ error: "Not a Solana token address." }, { status: 400 });
  const e = await readExitPrice(mint).catch(() => null);
  return Response.json({ exitPrice: e, explorer: e ? explorer("address", e.address) : null });
}

/** Publish (or refresh) a token's exit price on-chain from live quotes and CoinGecko data. */
export async function POST(_req: Request, ctx: RouteContext<"/api/oracle/[mint]">) {
  const { mint } = await ctx.params;
  if (!isSolanaAddress(mint)) return Response.json({ error: "Not a Solana token address." }, { status: 400 });

  const current = await readExitPrice(mint).catch(() => null);
  if (current && Date.now() / 1000 - current.updatedAt < MIN_REFRESH_SECS) {
    return Response.json({ exitPrice: current, explorer: explorer("address", current.address), fresh: true });
  }
  const t = await loadTokenReport(mint).catch(() => null);
  if (!t || !(t.priceUsd > 0)) return Response.json({ error: "Couldn't price this token." }, { status: 400 });
  try {
    const signature = await publishExitPrice(t);
    const e = await readExitPrice(mint);
    return Response.json({ exitPrice: e, signature, tx: explorer("tx", signature), explorer: e ? explorer("address", e.address) : null });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  }
}
