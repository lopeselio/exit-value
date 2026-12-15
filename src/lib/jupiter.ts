import "server-only";
import { cacheLife } from "next/cache";

const QUOTE_URL = "https://lite-api.jup.ag/swap/v1/quote";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const WSOL = "So11111111111111111111111111111111111111112";

export type SellQuote =
  | { ok: true; outUsd: number; impactPct: number; route: string[] }
  | { ok: false; reason: "no-route" | "error" };

/**
 * A live Jupiter quote for selling `rawAmount` (base units) of `mint` into USDC.
 * Used to check the model against a real, routable sale.
 */
export async function quoteSellToUsdc(mint: string, rawAmount: string): Promise<SellQuote> {
  "use cache";
  cacheLife("minutes");
  const qs = new URLSearchParams({
    inputMint: mint,
    outputMint: USDC,
    amount: rawAmount,
    slippageBps: "100",
    swapMode: "ExactIn",
  });
  try {
    const res = await fetch(`${QUOTE_URL}?${qs}`, { headers: { accept: "application/json" } });
    if (res.status === 400 || res.status === 404) return { ok: false, reason: "no-route" };
    if (!res.ok) return { ok: false, reason: "error" };
    const q = (await res.json()) as {
      outAmount?: string;
      priceImpactPct?: string;
      routePlan?: { swapInfo?: { label?: string } }[];
      errorCode?: string;
    };
    if (!q.outAmount) return { ok: false, reason: q.errorCode ? "no-route" : "error" };
    return {
      ok: true,
      outUsd: Number(q.outAmount) / 1e6,
      impactPct: Number(q.priceImpactPct ?? 0),
      route: [...new Set((q.routePlan ?? []).map((r) => r.swapInfo?.label).filter(Boolean) as string[])],
    };
  } catch {
    return { ok: false, reason: "error" };
  }
}

export interface LadderStep {
  sizeUsd: number; // sale size at the displayed price
  quote: SellQuote;
}

/** Quotes for selling increasing USD amounts of a token: where does the price break? */
export async function quoteLadder(mint: string, priceUsd: number, decimals: number, sizesUsd: number[]): Promise<LadderStep[]> {
  const steps: LadderStep[] = [];
  for (const sizeUsd of sizesUsd) {
    const raw = BigInt(Math.floor((sizeUsd / priceUsd) * 10 ** Math.min(decimals, 12))) * 10n ** BigInt(Math.max(0, decimals - 12));
    if (raw <= 0n) continue;
    steps.push({ sizeUsd, quote: await quoteSellToUsdc(mint, raw.toString()) });
  }
  return steps;
}

/** Live quote for selling `sizeUsd` worth (at the displayed price) of a token: the share lost, 1 for no route, null if unavailable. */
export async function lossForSale(mint: string, priceUsd: number, decimals: number, sizeUsd: number): Promise<number | null> {
  if (!(sizeUsd > 0) || !(priceUsd > 0)) return null;
  const d = Math.min(decimals, 12);
  const raw = BigInt(Math.floor((sizeUsd / priceUsd) * 10 ** d)) * 10n ** BigInt(Math.max(0, decimals - d));
  if (raw <= 0n) return null;
  const q = await quoteSellToUsdc(mint, raw.toString());
  if (q.ok) return Math.max(0, 1 - q.outUsd / sizeUsd);
  return q.reason === "no-route" ? 1 : null;
}
