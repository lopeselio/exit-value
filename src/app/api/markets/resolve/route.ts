import { resolveDue } from "@/lib/onchain/markets";

/** Settle due drain markets from CoinGecko pool data. Safe for anyone (or a schedule) to call. */
export async function GET() {
  const settled = await resolveDue().catch((e: Error) => ({ error: e.message }));
  return Response.json({ settled });
}
