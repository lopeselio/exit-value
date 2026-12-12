import "server-only";
import { getDustBalances, getTokenMarket } from "./coingecko";
import { WSOL } from "./jupiter";

/** Rent locked in one SPL token account (165 bytes), returned when the account is closed. */
export const TOKEN_ACCOUNT_RENT_SOL = 0.00203928;

export interface DeadBags {
  count: number;
  tokens: { address: string; symbol: string; valueUsd: number }[];
  rentSol: number;
  rentUsd: number;
}

/** Tokens worth under $1 (or unpriced): clutter that also locks up rent. */
export async function loadDeadBags(wallet: string): Promise<DeadBags> {
  const [dust, sol] = await Promise.all([getDustBalances(wallet), getTokenMarket(WSOL).catch(() => null)]);
  const dead = dust
    .map((b) => ({ address: b.address, symbol: b.symbol || "?", valueUsd: Number(b.value_usd ?? 0) || 0 }))
    .filter((b) => b.valueUsd < 1);
  const rentSol = dead.length * TOKEN_ACCOUNT_RENT_SOL;
  return { count: dead.length, tokens: dead.slice(0, 12), rentSol, rentUsd: rentSol * (Number(sol?.price_usd ?? 0) || 0) };
}
