import { maxSellWithin, PARTICIPATION } from "@/lib/exit";
import { createRecurringSell, planRecurring, usdToRaw } from "@/lib/orders";
import { isSolanaAddress } from "@/lib/report";
import { getHoldingRaw } from "@/lib/solana";
import { loadTokenReport } from "@/lib/token";

/** Build an unsigned Jupiter recurring order that runs the exit plan. The user signs it in their own wallet. */
export async function POST(req: Request) {
  const { user, mint, usd } = (await req.json().catch(() => ({}))) as { user?: string; mint?: string; usd?: number };
  if (!user || !mint || !isSolanaAddress(user) || !isSolanaAddress(mint)) {
    return Response.json({ error: "Bad wallet or token address." }, { status: 400 });
  }

  const t = await loadTokenReport(mint).catch(() => null);
  if (!t || !(t.priceUsd > 0)) return Response.json({ error: "Couldn't price this token." }, { status: 400 });
  if (t.token2022) {
    return Response.json({ error: `Jupiter recurring orders don't support Token-2022 tokens like ${t.symbol} yet.` }, { status: 400 });
  }

  const held = await getHoldingRaw(user, mint).catch(() => BigInt(0));
  if (held === BigInt(0)) return Response.json({ error: `This wallet holds no ${t.symbol}.` }, { status: 400 });
  const heldUsd = (Number(held) / 10 ** t.decimals) * t.priceUsd;

  const asked = Number(usd) || heldUsd;
  const want = Math.min(asked, heldUsd);
  const plan = planRecurring(want, maxSellWithin(t.depthUsd), (t.flow?.buyUsd24h ?? 0) * PARTICIPATION);
  if ("error" in plan) return Response.json({ error: plan.error }, { status: 400 });

  const inAmount = usdToRaw(plan.totalUsd, t.priceUsd, t.decimals, held);
  try {
    const order = await createRecurringSell(user, mint, inAmount, plan.orders, plan.intervalSec);
    return Response.json({ ...order, plan, symbol: t.symbol, capped: want < asked });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
