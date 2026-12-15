import "server-only";
import { loadJupiterLend } from "@/lib/jupiter-lend";
import { loadKamino, type Loan } from "@/lib/kamino";
import type { LpPosition } from "@/lib/legs";
import { loadMeteora } from "@/lib/meteora";
import { loadOrca } from "@/lib/orca";

export interface Defi {
  loans: Loan[];
  lps: LpPosition[];
  /** Protocols that couldn't be read this time, so a missing section isn't mistaken for "no positions". */
  unavailable: string[];
}

/** Every lending and liquidity position the wallet has across the protocols Exit Value reads, valued on the way out. */
export async function loadDefi(wallet: string): Promise<Defi> {
  const unavailable: string[] = [];
  const guard = <T,>(name: string, p: Promise<T[]>) => p.catch(() => (unavailable.push(name), [] as T[]));
  const [kamino, jupLend, meteora, orca] = await Promise.all([
    guard("Kamino", loadKamino(wallet)),
    guard("Jupiter Lend", loadJupiterLend(wallet)),
    guard("Meteora", loadMeteora(wallet)),
    guard("Orca", loadOrca(wallet)),
  ]);
  return {
    loans: [...kamino, ...jupLend].sort((a, b) => b.depositUsd - a.depositUsd),
    lps: [...meteora, ...orca].sort((a, b) => b.markUsd - a.markUsd),
    unavailable,
  };
}
