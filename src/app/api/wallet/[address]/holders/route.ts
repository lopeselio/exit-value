import type { NextRequest } from "next/server";
import { loadHolderSells } from "@/lib/holder-alerts";
import { isSolanaAddress } from "@/lib/report";

/** Top holders of this wallet's tokens who sold in the last 24h. Polled by the holder alerts panel. */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ address: string }> }) {
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) return Response.json({ error: "invalid address" }, { status: 400 });
  try {
    return Response.json({ at: Date.now(), ...(await loadHolderSells(address)) });
  } catch {
    return Response.json({ error: "upstream" }, { status: 502 });
  }
}
