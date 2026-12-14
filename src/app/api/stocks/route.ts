import { loadStockExits } from "@/lib/stocks";

/** Tokenized stocks you can exit into, with how cleanly each one sells back on Solana. */
export async function GET() {
  const stocks = await loadStockExits().catch(() => []);
  return Response.json(
    stocks
      .filter((s) => s.loss10k !== 1)
      .sort((a, b) => b.liquidityUsd - a.liquidityUsd)
      .map(({ symbol, name, image, mint, priceUsd, liquidityUsd, cleanChunkUsd, loss10k }) => ({ symbol, name, image, mint, priceUsd, liquidityUsd, cleanChunkUsd, loss10k })),
  );
}
