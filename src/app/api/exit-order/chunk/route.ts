import { maxSellWithin } from "@/lib/exit";
import { buildSell, usdToRaw } from "@/lib/orders";
import { isSolanaAddress } from "@/lib/report";
import { getHoldingRaw } from "@/lib/solana";
import { loadTokenReport } from "@/lib/token";

/**
 * Build an unsigned Jupiter swap that sells one safe chunk (under 2% price impact) into USDC.
 * Works for Token-2022 tokens, which Jupiter recurring orders don't support. The user signs it in their own wallet.
 */
export async function POST(req: Request) {
  const { user, mint, usd } = (await req.json().catch(() => ({}))) as { user?: string; mint?: string; usd?: number };
  if (!user || !mint || !isSolanaAddress(user) || !isSolanaAddress(mint)) {
    return Response.json({ error: "Bad wallet or token address." }, { status: 400 });
  }

  const t = await loadTokenReport(mint).catch(() => null);
  if (!t || !(t.priceUsd > 0)) return Response.json({ error: "Couldn't price this token." }, { status: 400 });

  const held = await getHoldingRaw(user, mint).catch(() => BigInt(0));
  if (held === BigInt(0)) return Response.json({ error: `This wallet holds no ${t.symbol}.` }, { status: 400 });

  const chunk = Math.max(1, maxSellWithin(t.depthUsd));
  const want = Math.min(Number(usd) || chunk, chunk);
  const raw = usdToRaw(want, t.priceUsd, t.decimals, held);
  const sellUsd = (Number(raw) / 10 ** t.decimals) * t.priceUsd;
  try {
    const sell = await buildSell(user, mint, raw);
    return Response.json({
      transaction: sell.transaction,
      symbol: t.symbol,
      sellUsd,
      outUsd: sell.outUsd,
      lossPct: Math.max(0, 1 - sell.outUsd / sellUsd),
      chunkUsd: chunk,
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
