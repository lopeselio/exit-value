import { buildChunk, ChunkError } from "@/lib/chunk";
import { isSolanaAddress } from "@/lib/report";

/**
 * Build an unsigned Jupiter swap that sells one safe chunk (under 2% price impact) into USDC, or into a
 * tokenized stock when `into` is a stock mint. Works for Token-2022 tokens, which Jupiter recurring orders
 * don't support. The user signs it in their own wallet.
 */
export async function POST(req: Request) {
  const { user, mint, usd, into } = (await req.json().catch(() => ({}))) as { user?: string; mint?: string; usd?: number; into?: string };
  if (!user || !mint || !isSolanaAddress(user) || !isSolanaAddress(mint) || (into && !isSolanaAddress(into))) {
    return Response.json({ error: "Bad wallet or token address." }, { status: 400 });
  }
  try {
    return Response.json(await buildChunk(user, mint, usd, into));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: e instanceof ChunkError ? 400 : 502 });
  }
}
