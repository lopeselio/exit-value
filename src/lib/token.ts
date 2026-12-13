import "server-only";
import {
  getTokenInfo, getTokenMarket, getTokenPools, getTopHolders, getTopTraders,
  type Holder, type PoolSummary, type TokenInfo, type Trader,
} from "./coingecko";
import { cleanChunkFromLadder, depthForChunk, exitValue, maxSellWithin } from "./exit";
import { loadExitFlow, type ExitFlow } from "./flow";
import { quoteLadder, type LadderStep } from "./jupiter";
import { getMintExtensions } from "./solana";

export type Severity = "ok" | "warn" | "bad";
export interface Check {
  label: string;
  detail: string;
  severity: Severity;
}

export interface TokenReport {
  address: string;
  name: string;
  symbol: string;
  image: string | null;
  priceUsd: number;
  decimals: number;
  token2022: boolean;
  mcapUsd: number;
  reserveUsd: number;
  volume24h: number;
  liquidityRatio: number; // reserve / market cap
  ladder: { sizeUsd: number; outUsd: number | null; loss: number | null; route: string[] }[];
  breakUsd: number | null; // first sale size that loses more than 10%
  clean2pct: number; // model: largest sale under 2% impact
  checks: Check[];
  score: number; // 0..100, higher is an easier exit
  grade: Grade;
  pools: PoolSummary[];
  holders: Holder[];
  overhang: { count: number; balanceUsd: number; unrealizedUsd: number; vsLiquidity: number };
  info: TokenInfo | null;
  flow: ExitFlow | null;
  depthUsd: number; // effective depth implied by the largest clean quote, else reserves
}

export type Grade = "A" | "B" | "C" | "D" | "F";
export const gradeFor = (score: number): Grade =>
  score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : score >= 40 ? "D" : "F";

const LADDER = [100, 1_000, 10_000, 50_000, 250_000, 1_000_000];
const num = (v: string | null | undefined) => (v == null ? NaN : Number(v));

export async function loadTokenReport(mint: string): Promise<TokenReport> {
  const [market, info, pools, holders, traders, ext] = await Promise.all([
    getTokenMarket(mint),
    getTokenInfo(mint).catch(() => null),
    getTokenPools(mint).catch(() => [] as PoolSummary[]),
    getTopHolders(mint, 20).catch(() => [] as Holder[]),
    getTopTraders(mint).catch(() => [] as Trader[]),
    getMintExtensions([mint]).then((r) => r[0] ?? null).catch(() => null),
  ]);
  // On-chain mint data wins; CoinGecko reports a revoked authority as the string "no".
  const present = (v: string | null | undefined) => Boolean(v && !["no", "none", "null", "false"].includes(v.toLowerCase()));
  const freezeAuthority = ext ? Boolean(ext.freezeAuthority) : present(info?.freeze_authority);
  const mintAuthority = ext ? Boolean(ext.mintAuthority) : present(info?.mint_authority);

  const priceUsd = num(market.price_usd) || 0;
  const mcapUsd = num(market.market_cap_usd) || num(market.fdv_usd) || 0;
  const reserveUsd = num(market.total_reserve_in_usd) || 0;
  const liquidityRatio = mcapUsd > 0 ? reserveUsd / mcapUsd : 0;

  // Ladder: only sizes that make sense for this token (up to ~2× its liquidity).
  const sizes = LADDER.filter((s) => s <= Math.max(reserveUsd * 2, 1_000));
  const steps: LadderStep[] = priceUsd > 0 ? await quoteLadder(mint, priceUsd, market.decimals, sizes) : [];
  const ladder = steps.map(({ sizeUsd, quote }) => {
    if (quote.ok) return { sizeUsd, outUsd: quote.outUsd, loss: Math.max(0, 1 - quote.outUsd / sizeUsd), route: quote.route };
    if (quote.reason === "no-route") return { sizeUsd, outUsd: 0, loss: 1, route: [] };
    // Quote service unavailable: fall back to the reserves model.
    const out = exitValue(sizeUsd, reserveUsd);
    return { sizeUsd, outUsd: out, loss: 1 - out / sizeUsd, route: ["model"] };
  });
  const breakUsd = ladder.find((s) => s.loss != null && s.loss > 0.1)?.sizeUsd ?? null;

  // Safe chunk straight from live quotes: the sale size where the loss crosses 2%, interpolated between steps.
  // Expressed as an equivalent depth so every exit plan built on it agrees with the ladder on the page.
  const quoted = ladder.filter((s) => s.outUsd != null && s.outUsd > 0 && s.route[0] !== "model" && s.loss != null);
  const chunkFromQuotes = cleanChunkFromLadder(quoted.map((s) => ({ sizeUsd: s.sizeUsd, loss: Math.max(0, s.loss!) })));
  const depthUsd = chunkFromQuotes != null ? depthForChunk(chunkFromQuotes) : reserveUsd;
  const flow = await loadExitFlow(pools, holders).catch(() => null);

  // Holders sitting on paper profits are the ones most likely to sell ahead of you.
  const inProfit = traders.filter((t) => num(t.unrealized_pnl_usd) > 0 && num(t.token_balance) > 0);
  const overhangBalance = inProfit.reduce((s, t) => s + num(t.token_balance) * priceUsd, 0);
  const overhang = {
    count: inProfit.length,
    balanceUsd: overhangBalance,
    unrealizedUsd: inProfit.reduce((s, t) => s + num(t.unrealized_pnl_usd), 0),
    vsLiquidity: reserveUsd > 0 ? overhangBalance / reserveUsd : 0,
  };

  const checks: Check[] = [];
  const add = (severity: Severity, label: string, detail: string) => checks.push({ severity, label, detail });

  if (info?.is_honeypot === true) add("bad", "Honeypot", "Buys work but sells are blocked. There is no exit.");
  if (freezeAuthority) add("bad", "Freeze authority is active", "The issuer can freeze your tokens so you can't sell them.");
  else if (info || ext) add("ok", "No freeze authority", "Nobody can freeze your balance.");
  if (ext?.permanentDelegate) add("bad", "Permanent delegate", "The issuer can move or burn anyone's tokens at any time. You can't revoke it.");
  if (ext?.transferFeeBps) add(ext.transferFeeBps >= 300 ? "bad" : "warn", `${(ext.transferFeeBps / 100).toFixed(2)}% transfer fee`, "Every transfer, including your sale, pays this fee to the issuer.");
  if (ext?.transferHook) add("warn", "Transfer hook", "Every transfer runs the issuer's own program, which can block or change a sale.");
  if (ext?.pausable) add("warn", "Transfers can be paused", "The issuer can freeze all exits at once.");
  if (mintAuthority) add("warn", "Mint authority is active", "New supply can be printed, diluting every holder.");
  else if (info || ext) add("ok", "Supply is fixed", "Mint authority is revoked.");

  if (liquidityRatio < 0.01) add("bad", "Liquidity under 1% of market cap", `Only ${(liquidityRatio * 100).toFixed(2)}% of the token's value sits in pools.`);
  else if (liquidityRatio < 0.05) add("warn", "Thin liquidity", `Pools hold ${(liquidityRatio * 100).toFixed(1)}% of market cap.`);
  else add("ok", "Healthy liquidity", `Pools hold ${(liquidityRatio * 100).toFixed(1)}% of market cap.`);

  const top10 = num(info?.holders?.distribution_percentage?.top_10 ?? null);
  if (Number.isFinite(top10)) {
    if (top10 > 50) add("bad", "Top 10 hold most of the supply", `${top10.toFixed(0)}% sits in 10 wallets.`);
    else if (top10 > 30) add("warn", "Concentrated holders", `Top 10 wallets hold ${top10.toFixed(0)}%.`);
    else add("ok", "Spread-out holders", `Top 10 wallets hold ${top10.toFixed(0)}%.`);
  }
  const dev = num(info?.developer_holding_percentage ?? null);
  if (Number.isFinite(dev) && dev > 5) add(dev > 15 ? "bad" : "warn", "Developer still holds a lot", `${dev.toFixed(1)}% of supply.`);

  const main = pools[0];
  if (main?.lockedPct != null) {
    if (main.lockedPct < 50) add("warn", "Liquidity mostly unlocked", `${main.lockedPct.toFixed(0)}% of the main pool is locked; the rest can be pulled.`);
    else add("ok", "Liquidity locked", `${main.lockedPct.toFixed(0)}% of the main pool is locked.`);
  }
  if (flow && flow.holdersSelling.length > 0) {
    add("warn", "Top holders are selling", `${flow.holdersSelling.length} of the top 20 holders sold in the last 24h.`);
  }
  if (overhang.vsLiquidity > 0.75) {
    add("warn", "Profit-takers outweigh the pool", `Top traders in profit hold ${overhang.vsLiquidity.toFixed(1)}× the pool's liquidity.`);
  }
  if (breakUsd != null) {
    const size = `$${breakUsd.toLocaleString("en-US")}`;
    if (breakUsd <= 1_000) add("bad", `A ${size} sale loses over 10%`, "Even small exits move the price hard.");
    else if (breakUsd <= 50_000) add("warn", `A ${size} sale loses over 10%`, "Mid-size exits move the price a lot.");
  }

  // Score: start at 100 and subtract per problem, weighted by how directly it blocks an exit.
  let score = 100;
  for (const c of checks) score -= c.severity === "bad" ? 30 : c.severity === "warn" ? 12 : 0;
  if (liquidityRatio < 0.05) score -= 5;
  if (breakUsd != null && breakUsd <= 10_000) score -= 10;
  if (info?.is_honeypot === true || freezeAuthority) score = Math.min(score, 15);
  score = Math.max(0, Math.min(100, score));

  return {
    address: mint,
    name: info?.name ?? market.name,
    symbol: info?.symbol ?? market.symbol,
    image: info?.image_url ?? null,
    priceUsd,
    decimals: market.decimals,
    token2022: Boolean(ext?.token2022),
    mcapUsd,
    reserveUsd,
    volume24h: num(market.volume_usd?.h24) || 0,
    liquidityRatio,
    ladder,
    breakUsd,
    clean2pct: maxSellWithin(reserveUsd),
    checks: checks.sort((a, b) => ({ bad: 0, warn: 1, ok: 2 })[a.severity] - ({ bad: 0, warn: 1, ok: 2 })[b.severity]),
    score,
    grade: gradeFor(score),
    pools: pools.slice(0, 5),
    holders: holders.slice(0, 10),
    overhang,
    info,
    flow,
    depthUsd: Number.isFinite(depthUsd) ? depthUsd : reserveUsd,
  };
}
