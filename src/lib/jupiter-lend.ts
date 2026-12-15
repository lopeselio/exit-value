import "server-only";
import { cacheLife } from "next/cache";
import type { Loan } from "@/lib/kamino";
import { mapLimit, valueLeg } from "@/lib/legs";

const API = "https://lite-api.jup.ag/lend/v1/borrow/positions";

interface JToken { address: string; symbol: string; decimals: number; price: string }
interface JPosition {
  address: string; // position NFT mint
  supply: string; // collateral, raw units
  borrow: string; // debt, raw units
  isLiquidated: boolean;
  vault: { id: number; supplyToken: JToken; borrowToken: JToken; liquidationThreshold: string; metadata?: { multiply?: boolean } };
}

/** Jupiter Lend borrow positions, with the collateral valued at what it would really sell for. */
export async function loadJupiterLend(wallet: string): Promise<Loan[]> {
  "use cache";
  cacheLife("minutes");
  const res = await fetch(`${API}?users=${wallet}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`Jupiter Lend API ${res.status}`);
  const rows = ((await res.json()) as JPosition[]).filter((p) => Number(p.supply) > 0 && Number(p.borrow) > 0);
  return mapLimit(rows, 3, async (p): Promise<Loan> => {
    const v = p.vault;
    const collAmount = Number(p.supply) / 10 ** v.supplyToken.decimals;
    const debtAmount = Number(p.borrow) / 10 ** v.borrowToken.decimals;
    const oracle = Number(v.supplyToken.price) || 0;
    const lt = Number(v.liquidationThreshold) / 1000; // per-mille
    const leg = await valueLeg(v.supplyToken.address, collAmount, { symbol: v.supplyToken.symbol, priceUsd: oracle, decimals: v.supplyToken.decimals });
    // Jupiter Lend's own oracle price is the "on paper" figure, so the gap is only the exit.
    const depositUsd = collAmount * oracle || leg.markUsd;
    const ratio = leg.markUsd > 0 ? leg.exitUsd / leg.markUsd : 0;
    const exitUsd = leg.how === "stable" ? depositUsd : Math.min(depositUsd, depositUsd * ratio);
    const debtUsd = debtAmount * (Number(v.borrowToken.price) || 1);
    return {
      protocol: "Jupiter Lend",
      obligation: p.address,
      kind: v.metadata?.multiply ? "Multiply" : "Lending",
      leverage: depositUsd > debtUsd ? depositUsd / (depositUsd - debtUsd) : 1,
      collateral: [{ ...leg, symbol: v.supplyToken.symbol, markUsd: depositUsd, exitUsd, liquidationLtv: lt }],
      debt: [{ mint: v.borrowToken.address, symbol: v.borrowToken.symbol, amount: debtAmount, usd: debtUsd, borrowFactor: 1 }],
      depositUsd,
      exitUsd,
      debtUsd,
      bufferAtPrice: depositUsd > 0 ? 1 - debtUsd / (depositUsd * lt) : -1,
      bufferAtExit: exitUsd > 0 ? 1 - debtUsd / (exitUsd * lt) : -1,
      ltvAtPrice: depositUsd > 0 ? debtUsd / depositUsd : 0,
      ltvAtExit: exitUsd > 0 ? debtUsd / exitUsd : Infinity,
      liquidationLtv: lt,
      netAtPrice: depositUsd - debtUsd,
      netAtExit: exitUsd - debtUsd,
    };
  });
}
