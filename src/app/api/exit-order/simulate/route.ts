import { isSolanaAddress } from "@/lib/report";
import { simulateSwap } from "@/lib/solana";

/** Dry-run an unsigned chunk sale on mainnet: would it go through, and what would it do to the wallet? */
export async function POST(req: Request) {
  const { transaction, user } = (await req.json().catch(() => ({}))) as { transaction?: string; user?: string };
  if (!transaction || !user || !isSolanaAddress(user)) return Response.json({ error: "Missing transaction or wallet." }, { status: 400 });
  try {
    return Response.json(await simulateSwap(transaction, user));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
