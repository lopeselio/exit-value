import type { NextRequest } from "next/server";
import { isSolanaAddress, loadReport } from "@/lib/report";

/** Liquidity snapshot for Drain Watch polling. Reads go through the cached CoinGecko client. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/wallet/[address]/liquidity">) {
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) return Response.json({ error: "invalid address" }, { status: 400 });
  try {
    const r = await loadReport(address, { quotes: false });
    return Response.json({
      at: Date.now(),
      positions: r.positions.slice(0, 40).map((p) => ({
        address: p.address, symbol: p.symbol, reserveUsd: p.reserveUsd, markUsd: p.markUsd, exitUsd: p.exitUsd, tier: p.tier,
      })),
    });
  } catch {
    return Response.json({ error: "upstream" }, { status: 502 });
  }
}
