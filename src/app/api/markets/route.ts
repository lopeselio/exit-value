import { openMarket } from "@/lib/onchain/markets";
import { explorer, listMarkets } from "@/lib/onchain/program";
import { isSolanaAddress } from "@/lib/report";

export async function GET() {
  const markets = await listMarkets().catch(() => []);
  return Response.json({ markets });
}

/** Open a drain market: "Will this pool lose X% of its liquidity within N hours?" */
export async function POST(req: Request) {
  const { pool, thresholdBps, durationSecs } = (await req.json().catch(() => ({}))) as { pool?: string; thresholdBps?: number; durationSecs?: number };
  if (!pool || !isSolanaAddress(pool)) return Response.json({ error: "Not a pool address." }, { status: 400 });
  try {
    const r = await openMarket(pool, Number(thresholdBps), Number(durationSecs));
    return Response.json({ ...r, tx: "signature" in r ? explorer("tx", r.signature) : null });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
