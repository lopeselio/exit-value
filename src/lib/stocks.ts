import "server-only";
import { cacheLife } from "next/cache";
import { maxSellWithin } from "./exit";
import { quoteLadder } from "./jupiter";

const BASE_URL = process.env.COINGECKO_BASE_URL ?? "https://pro-api.coingecko.com/api/v3";

async function cg<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, { headers: { "x-cg-pro-api-key": process.env.COINGECKO_API_KEY ?? "", accept: "application/json" } });
  if (!res.ok) throw new Error(`CoinGecko API error (${res.status})`);
  return res.json() as Promise<T>;
}

export interface StockExit {
  id: string;
  symbol: string;
  name: string;
  image: string;
  mint: string;
  decimals: number;
  priceUsd: number;
  marketCapUsd: number;
  liquidityUsd: number; // across the token's Solana pools
  cleanChunkUsd: number; // largest sale under 2% impact on Solana
  loss10k: number | null; // live Jupiter quote, share lost selling $10K
  loss100k: number | null;
}

/** Solana mint for a CoinGecko coin, or null if it isn't on Solana. */
async function solanaMint(id: string): Promise<string | null> {
  "use cache";
  cacheLife("days");
  const c = await cg<{ platforms?: Record<string, string> }>(`/coins/${id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`);
  return c.platforms?.solana || null;
}

/**
 * Tokenized stocks (CoinGecko's xStocks category) and what they actually fetch if sold on Solana:
 * pool liquidity from CoinGecko onchain data and live Jupiter quotes for $10K and $100K sales.
 */
export async function loadStockExits(limit = 16): Promise<StockExit[]> {
  "use cache";
  cacheLife("minutes");
  const coins = await cg<{ id: string; symbol: string; name: string; image: string; current_price: number; market_cap: number }[]>(
    `/coins/markets?vs_currency=usd&category=xstocks-ecosystem&order=market_cap_desc&per_page=${limit}`,
  );
  const withMint = (await Promise.all(coins.map(async (c) => ({ c, mint: await solanaMint(c.id).catch(() => null) })))).filter(
    (x): x is { c: (typeof coins)[number]; mint: string } => x.mint != null,
  );

  const onchain = await cg<{ data: { attributes: { address: string; decimals: number; total_reserve_in_usd: string | null } }[] }>(
    `/onchain/networks/solana/tokens/multi/${withMint.map((x) => x.mint).join(",")}`,
  );
  const byMint = new Map(onchain.data.map((d) => [d.attributes.address, d.attributes]));

  const out: StockExit[] = [];
  for (const { c, mint } of withMint) {
    const o = byMint.get(mint);
    if (!o || !(c.current_price > 0)) continue;
    const liquidityUsd = Number(o.total_reserve_in_usd ?? 0);
    const ladder = await quoteLadder(mint, c.current_price, o.decimals, [10_000, 100_000]).catch(() => []);
    const loss = (size: number) => {
      const q = ladder.find((s) => s.sizeUsd === size)?.quote;
      return q?.ok ? Math.max(0, 1 - q.outUsd / size) : q && q.reason === "no-route" ? 1 : null;
    };
    out.push({
      id: c.id,
      symbol: c.symbol.toUpperCase().replace(/X$/, "x"),
      name: c.name,
      image: c.image,
      mint,
      decimals: o.decimals,
      priceUsd: c.current_price,
      marketCapUsd: c.market_cap,
      liquidityUsd,
      cleanChunkUsd: maxSellWithin(liquidityUsd),
      loss10k: loss(10_000),
      loss100k: loss(100_000),
    });
  }
  return out;
}
