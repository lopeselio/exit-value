import "server-only";
import { USDC } from "./jupiter";

const JUP = "https://lite-api.jup.ag";
export const MIN_ORDER_USD = 50; // Jupiter recurring minimums
export const MIN_TOTAL_USD = 100;
const MIN_INTERVAL = 600; // never faster than every 10 minutes
const MAX_INTERVAL = 7 * 86_400;

export interface OrderPlan {
  totalUsd: number;
  orders: number;
  orderUsd: number;
  intervalSec: number;
}

/**
 * Turn an exit plan into a Jupiter recurring order: chunks under 2% impact (but at least Jupiter's $50
 * minimum), spaced so daily selling stays within `perDayUsd` (20% of the pools' daily buy volume).
 */
export function planRecurring(totalUsd: number, chunkUsd: number, perDayUsd: number): OrderPlan | { error: string } {
  if (totalUsd < MIN_TOTAL_USD) return { error: `Jupiter recurring orders need at least $${MIN_TOTAL_USD} in total.` };
  let orderUsd = Math.max(MIN_ORDER_USD, Math.min(chunkUsd, totalUsd / 2));
  let orders = Math.max(2, Math.ceil(totalUsd / orderUsd));
  orderUsd = totalUsd / orders;
  if (orderUsd < MIN_ORDER_USD) {
    orders = Math.floor(totalUsd / MIN_ORDER_USD);
    orderUsd = totalUsd / orders;
  }
  const perDay = perDayUsd > 0 ? perDayUsd : orderUsd; // no flow data: one order a day
  const raw = (86_400 * orderUsd) / perDay;
  const intervalSec = Math.round(Math.min(MAX_INTERVAL, Math.max(MIN_INTERVAL, raw)) / 60) * 60;
  return { totalUsd, orders, orderUsd, intervalSec };
}

async function jup<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${JUP}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `Jupiter ${res.status}`);
  return json;
}

/** Unsigned transaction that deposits `inAmount` and schedules `orders` sells into USDC. */
export function createRecurringSell(user: string, mint: string, inAmount: bigint, orders: number, intervalSec: number) {
  return jup<{ requestId: string; transaction: string }>("/recurring/v1/createOrder", {
    user,
    inputMint: mint,
    outputMint: USDC,
    params: {
      time: { inAmount: Number(inAmount), numberOfOrders: orders, interval: intervalSec, minPrice: null, maxPrice: null, startAt: null },
    },
  });
}

export function executeRecurring(requestId: string, signedTransaction: string) {
  return jup<{ signature?: string; status?: string; order?: string; error?: string }>("/recurring/v1/execute", {
    requestId,
    signedTransaction,
  });
}

/** What a one-shot sale pays out in: USDC by default, or another token such as a tokenized stock. */
export interface SellInto {
  mint: string;
  decimals: number;
  priceUsd: number;
}
const INTO_USDC: SellInto = { mint: USDC, decimals: 6, priceUsd: 1 };

/** Unsigned one-shot swap: sell `amount` base units of `mint` for USDC, or for `into`. */
export async function buildSell(user: string, mint: string, amount: bigint, into: SellInto = INTO_USDC) {
  const qs = new URLSearchParams({ inputMint: mint, outputMint: into.mint, amount: amount.toString(), slippageBps: "300" });
  const qr = await fetch(`${JUP}/swap/v1/quote?${qs}`, { cache: "no-store" });
  const quote = (await qr.json()) as { outAmount?: string; priceImpactPct?: string; error?: string };
  if (!qr.ok || !quote.outAmount) throw new Error(quote.error ?? "No route to sell this token right now.");
  const { swapTransaction } = await jup<{ swapTransaction: string }>("/swap/v1/swap", {
    quoteResponse: quote,
    userPublicKey: user,
    dynamicComputeUnitLimit: true,
    prioritizationFeeLamports: "auto",
  });
  const outUnits = Number(quote.outAmount) / 10 ** into.decimals;
  return { transaction: swapTransaction, outUnits, outUsd: outUnits * into.priceUsd, impactPct: Number(quote.priceImpactPct ?? 0) };
}

/** USD → base units, capped at what the wallet holds. */
export function usdToRaw(usd: number, priceUsd: number, decimals: number, held: bigint): bigint {
  if (!(priceUsd > 0) || !(usd > 0)) return BigInt(0);
  const tokens = usd / priceUsd;
  const d = Math.min(decimals, 9);
  const raw = BigInt(Math.floor(tokens * 10 ** d)) * BigInt(10) ** BigInt(Math.max(0, decimals - d));
  return raw > held ? held : raw;
}
