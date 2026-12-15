import "server-only";
import { cacheLife } from "next/cache";
import { mapLimit, valueLeg, type Leg } from "@/lib/legs";

const API = "https://api.kamino.finance";

interface KAsset { mint: string; symbol: string; amount: string; value: string; price: string; liquidationLtv?: string; borrowFactor?: string }
interface KPosition {
  obligation: string;
  market: string;
  tag: string;
  totalDepositValue: string;
  totalBorrowValue: string;
  ltv: string;
  liquidationLtv: string;
  leverage: string;
  deposits: KAsset[];
  borrows: KAsset[];
}

export interface Collateral extends Leg { liquidationLtv: number }
export interface Debt { mint: string; symbol: string; amount: number; usd: number; borrowFactor: number }

/** One Kamino loan, its collateral valued at what it would really sell for. */
export interface Loan {
  protocol: string; // Kamino, Jupiter Lend
  obligation: string;
  kind: string; // Lending, Multiply, Leverage
  leverage: number;
  collateral: Collateral[];
  debt: Debt[];
  depositUsd: number; // collateral at Kamino's oracle price
  exitUsd: number; // collateral sold into USDC
  debtUsd: number;
  /** Liquidation buffer: how far collateral value can fall before liquidation. 0.3 means 30% headroom. */
  bufferAtPrice: number;
  bufferAtExit: number;
  ltvAtPrice: number;
  ltvAtExit: number;
  liquidationLtv: number;
  netAtPrice: number; // collateral minus debt, on paper
  netAtExit: number; // what you'd keep if you sold the collateral and repaid
}

async function portfolio(wallet: string): Promise<{ kind: string; p: KPosition }[]> {
  "use cache";
  cacheLife("minutes");
  const res = await fetch(`${API}/portfolio/${wallet}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`Kamino API ${res.status}`);
  const d = (await res.json()) as Record<string, unknown>;
  const pick = (k: string, kind: string) => ((d[k] as KPosition[] | undefined) ?? []).map((p) => ({ kind, p }));
  return [...pick("lending", "Lending"), ...pick("multiply", "Multiply"), ...pick("leverage", "Leverage")];
}

export async function loadKamino(wallet: string): Promise<Loan[]> {
  "use cache";
  cacheLife("minutes");
  const rows = (await portfolio(wallet)).filter(({ p }) => Number(p.totalBorrowValue) > 1 && p.deposits.length > 0);
  const loans = await mapLimit(rows, 3, async ({ kind, p }) => {
    const collateral = await mapLimit(p.deposits, 3, async (a): Promise<Collateral> => ({
      ...(await valueLeg(a.mint, Number(a.amount), { symbol: a.symbol, priceUsd: Number(a.price) })),
      liquidationLtv: Number(a.liquidationLtv ?? p.liquidationLtv),
    }));
    // Keep Kamino's own collateral price as the "on paper" figure, so the gap is purely the exit.
    collateral.forEach((c, i) => {
      const kv = Number(p.deposits[i].value);
      if (kv > 0) {
        const r = c.markUsd > 0 ? c.exitUsd / c.markUsd : 0;
        c.markUsd = kv;
        c.exitUsd = c.how === "stable" ? kv : Math.min(kv, kv * r);
      }
    });
    const debt: Debt[] = p.borrows.map((b) => ({
      mint: b.mint, symbol: b.symbol, amount: Number(b.amount), usd: Number(b.value), borrowFactor: Number(b.borrowFactor ?? 1) || 1,
    }));
    const debtUsd = debt.reduce((s, b) => s + b.usd, 0);
    const adjDebt = debt.reduce((s, b) => s + b.usd * b.borrowFactor, 0);
    const depositUsd = collateral.reduce((s, c) => s + c.markUsd, 0);
    const exitUsd = collateral.reduce((s, c) => s + c.exitUsd, 0);
    const limitAtPrice = collateral.reduce((s, c) => s + c.markUsd * c.liquidationLtv, 0);
    const limitAtExit = collateral.reduce((s, c) => s + c.exitUsd * c.liquidationLtv, 0);
    return {
      protocol: "Kamino",
      obligation: p.obligation,
      kind: p.tag && p.tag !== "Vanilla" ? p.tag.replace(/([a-z])([A-Z])/g, "$1 $2") : kind,
      leverage: Number(p.leverage) || 1,
      collateral,
      debt,
      depositUsd,
      exitUsd,
      debtUsd,
      bufferAtPrice: limitAtPrice > 0 ? 1 - adjDebt / limitAtPrice : -1,
      bufferAtExit: limitAtExit > 0 ? 1 - adjDebt / limitAtExit : -1,
      ltvAtPrice: depositUsd > 0 ? debtUsd / depositUsd : 0,
      ltvAtExit: exitUsd > 0 ? debtUsd / exitUsd : Infinity,
      liquidationLtv: limitAtPrice > 0 && depositUsd > 0 ? limitAtPrice / depositUsd : Number(p.liquidationLtv),
      netAtPrice: depositUsd - debtUsd,
      netAtExit: exitUsd - debtUsd,
    } satisfies Loan;
  });
  return loans.sort((a, b) => b.depositUsd - a.depositUsd);
}
