import { buildClaimTx, getMarket, getPosition } from "@/lib/onchain/program";
import { isSolanaAddress } from "@/lib/report";

/** GET: a wallet's position. POST: unsigned claim transaction. */
export async function GET(req: Request, ctx: RouteContext<"/api/markets/[id]/claim">) {
  const id = Number((await ctx.params).id);
  const user = new URL(req.url).searchParams.get("user") ?? "";
  if (!isSolanaAddress(user)) return Response.json({ position: null });
  return Response.json({ position: await getPosition(id, user).catch(() => null) });
}

export async function POST(req: Request, ctx: RouteContext<"/api/markets/[id]/claim">) {
  const id = Number((await ctx.params).id);
  const { user } = (await req.json().catch(() => ({}))) as { user?: string };
  if (!user || !isSolanaAddress(user)) return Response.json({ error: "Connect a wallet first." }, { status: 400 });
  const [m, p] = await Promise.all([getMarket(id).catch(() => null), getPosition(id, user).catch(() => null)]);
  if (!m || m.outcome === "open") return Response.json({ error: "This market hasn't settled yet." }, { status: 400 });
  if (!p || p.claimed) return Response.json({ error: p?.claimed ? "Already claimed." : "No stake in this market." }, { status: 400 });
  try {
    return Response.json({ transaction: await buildClaimTx(id, user) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
