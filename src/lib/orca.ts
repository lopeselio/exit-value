import "server-only";
import { cacheLife } from "next/cache";
import { lpPosition, mapLimit, type LpPosition } from "@/lib/legs";
import { getTokenAccounts } from "@/lib/solana";

const API = "https://api.orca.so/v2/solana/positions";

interface Bal { token?: string; amount: string; priceInRefAsset?: string; balanceInRefAsset?: string }
interface OrcaPosition {
  address: string;
  whirlpoolAddress: string;
  tokenA: string;
  tokenB: string;
  meta: {
    lowerPrice: number;
    upperPrice: number;
    currentPrice: number;
    balanceSnapshot: { tokenA: Bal; tokenB: Bal; tokenFeeA?: Bal; tokenFeeB?: Bal };
  };
}
interface OrcaToken { address: string; decimals: number; metadata?: { symbol?: string } }

/**
 * Orca Whirlpool positions: the wallet holds each position as an NFT, so find the NFTs on Solana,
 * then ask Orca's API for the tokens inside them.
 */
export async function loadOrca(wallet: string): Promise<LpPosition[]> {
  "use cache";
  cacheLife("minutes");
  const nfts = (await getTokenAccounts(wallet)).filter((a) => a.decimals === 0 && a.amount === 1).map((a) => a.mint).slice(0, 150);
  if (nfts.length === 0) return [];
  const batches: string[][] = [];
  for (let i = 0; i < nfts.length; i += 50) batches.push(nfts.slice(i, i + 50));
  const pages = await mapLimit(batches, 2, async (b) => {
    const res = await fetch(`${API}?addresses=${b.join(",")}`, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`Orca API ${res.status}`);
    return ((await res.json()) as { data: { positions: OrcaPosition[]; tokens: OrcaToken[] } }).data;
  });
  const tokens = new Map(pages.flatMap((p) => p.tokens ?? []).map((t) => [t.address, t]));
  const positions = pages.flatMap((p) => p.positions ?? []);
  const found = await mapLimit(positions.slice(0, 12), 3, (p) => {
    const s = p.meta.balanceSnapshot;
    const leg = (mint: string, b: Bal) => ({
      mint,
      amount: Number(b.amount) || 0,
      symbol: tokens.get(mint)?.metadata?.symbol,
      decimals: tokens.get(mint)?.decimals,
      priceUsd: Number(b.priceInRefAsset) || undefined,
    });
    return lpPosition({
      protocol: "Orca Whirlpool",
      id: p.address,
      pool: p.whirlpoolAddress,
      inRange: p.meta.currentPrice >= p.meta.lowerPrice && p.meta.currentPrice <= p.meta.upperPrice,
      feesUsd: Number(s.tokenFeeA?.balanceInRefAsset ?? 0) + Number(s.tokenFeeB?.balanceInRefAsset ?? 0),
      lockedPct: 0,
      tokens: [leg(p.tokenA, s.tokenA), leg(p.tokenB, s.tokenB)],
    });
  });
  return found.filter((p) => p.markUsd >= 1);
}
