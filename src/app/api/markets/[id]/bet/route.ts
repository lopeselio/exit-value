import { buildBetTx, getMarket } from "@/lib/onchain/program";
import { isSolanaAddress } from "@/lib/report";

/** Unsigned devnet bet transaction for the user's wallet to sign. */
export async function POST(req: Request, ctx: RouteContext<"/api/markets/[id]/bet">) {
  const id = Number((await ctx.params).id);
  const { user, side, sol } = (await req.json().catch(() => ({}))) as { user?: string; side?: string; sol?: number };
  if (!user || !isSolanaAddress(user)) return Response.json({ error: "Connect a wallet first." }, { status: 400 });
  if (side !== "yes" && side !== "no") return Response.json({ error: "Pick a side." }, { status: 400 });
  const lamports = Math.round(Number(sol) * 1e9);
  if (!(lamports >= 1_000_000)) return Response.json({ error: "Minimum stake is 0.001 SOL." }, { status: 400 });
  const m = await getMarket(id).catch(() => null);
  if (!m || m.outcome !== "open" || Date.now() / 1000 >= m.endTs) return Response.json({ error: "This market is closed." }, { status: 400 });
  try {
    return Response.json({ transaction: await buildBetTx(id, user, side, lamports) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
