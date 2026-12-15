import "server-only";
import { getTokenMarket } from "@/lib/coingecko";
import { exitValue, STABLES } from "@/lib/exit";
import { quoteSellToUsdc } from "@/lib/jupiter";

/** One token amount inside a DeFi position (collateral, LP side), valued on the way out. */
export interface Leg {
  mint: string;
  symbol: string;
  amount: number; // whole tokens
  priceUsd: number; // CoinGecko price
  markUsd: number; // amount at the CoinGecko price
  exitUsd: number; // what selling it into USDC would fetch
  how: "stable" | "quote" | "model" | "none";
}

const raw = (amount: number, decimals: number) => {
  const d = Math.min(decimals, 12);
  return (BigInt(Math.floor(amount * 10 ** d)) * 10n ** BigInt(Math.max(0, decimals - d))).toString();
};

/**
 * Value a token amount the way Exit Value values a wallet: CoinGecko for the price and pool depth,
 * a live Jupiter quote for the sale itself, and the pool-reserve model when there's no route.
 */
export async function valueLeg(mint: string, amount: number, fallback: { symbol?: string; priceUsd?: number; decimals?: number } = {}): Promise<Leg> {
  const m = await getTokenMarket(mint).catch(() => null);
  const symbol = m?.symbol ?? fallback.symbol ?? mint.slice(0, 4);
  const priceUsd = Number(m?.price_usd ?? 0) || fallback.priceUsd || 0;
  const decimals = m?.decimals ?? fallback.decimals ?? 9;
  const markUsd = amount * priceUsd;
  const base = { mint, symbol, amount, priceUsd, markUsd };
  if (markUsd <= 0) return { ...base, exitUsd: 0, how: "none" };
  if (STABLES.has(mint)) return { ...base, exitUsd: markUsd, how: "stable" };
  const q = markUsd >= 1 ? await quoteSellToUsdc(mint, raw(amount, decimals)) : null;
  if (q?.ok) return { ...base, exitUsd: Math.min(q.outUsd, markUsd), how: "quote" };
  // No route at this size means there's no way to sell it all at once, as everywhere else in Exit Value.
  if (q && q.reason === "no-route") return { ...base, exitUsd: 0, how: "none" };
  const reserve = Number(m?.total_reserve_in_usd ?? 0);
  return { ...base, exitUsd: reserve > 0 ? exitValue(markUsd, reserve) : 0, how: reserve > 0 ? "model" : "none" };
}

/** Run `fn` over `items` with at most `limit` in flight, keeping order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

/** A liquidity position (Meteora DLMM, Orca Whirlpool): withdraw it and you hold both tokens, then sell them. */
export interface LpPosition {
  protocol: string;
  id: string; // position address
  pool: string; // pool address
  name: string; // "WIF / SOL"
  inRange: boolean | null;
  legs: Leg[];
  feesUsd: number; // unclaimed fees, at the CoinGecko price
  lockedPct: number; // permanently locked liquidity, which can never be withdrawn
  markUsd: number;
  exitUsd: number;
}

export async function lpPosition(p: Omit<LpPosition, "legs" | "markUsd" | "exitUsd" | "name"> & { tokens: { mint: string; amount: number; symbol?: string; decimals?: number; priceUsd?: number }[] }): Promise<LpPosition> {
  const free = 1 - p.lockedPct / 100;
  const legs = await Promise.all(
    p.tokens.map(async (t) => {
      const full = await valueLeg(t.mint, t.amount, { symbol: t.symbol, decimals: t.decimals, priceUsd: t.priceUsd });
      if (free >= 0.999) return full;
      // Only the unlocked share can come out, and only that share gets sold.
      const out = free > 0.001 ? await valueLeg(t.mint, t.amount * free, { symbol: t.symbol, decimals: t.decimals, priceUsd: t.priceUsd }) : null;
      return { ...full, exitUsd: out?.exitUsd ?? 0 };
    }),
  );
  return {
    protocol: p.protocol, id: p.id, pool: p.pool, inRange: p.inRange, feesUsd: p.feesUsd, lockedPct: p.lockedPct, legs,
    name: legs.map((l) => l.symbol).join(" / "),
    markUsd: legs.reduce((s, l) => s + l.markUsd, 0) + p.feesUsd,
    exitUsd: legs.reduce((s, l) => s + l.exitUsd, 0) + p.feesUsd * free,
  };
}
