/**
 * How close is the pool-reserve model to real sell quotes?
 *
 *   node --env-file=.env.local scripts/model-accuracy.mjs
 *
 * Takes Solana tokens from CoinGecko's trending and top pools, prices a sale of $1K, $10K and $50K
 * with the same constant-product model the app uses (lib/exit.ts), asks Jupiter for a real quote of
 * the same sale, and compares the two. Writes docs/model-accuracy.json.
 */
import { writeFileSync, mkdirSync } from "node:fs";

const CG = process.env.COINGECKO_BASE_URL ?? "https://pro-api.coingecko.com/api/v3";
const KEY = process.env.COINGECKO_API_KEY;
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SKIP = new Set([USDC, "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", "So11111111111111111111111111111111111111112"]);
const SIZES = [1_000, 10_000, 50_000];
const FEE = 0.003;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cg(path) {
  const r = await fetch(`${CG}${path}`, { headers: { "x-cg-pro-api-key": KEY, accept: "application/json" } });
  if (!r.ok) throw new Error(`CoinGecko ${r.status} ${path}`);
  return r.json();
}

/** Same formula as exitValue() in src/lib/exit.ts. */
const model = (v, reserve) => ((reserve / 2) * v) / (reserve / 2 + v) * (1 - FEE);

async function quote(mint, raw) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`https://lite-api.jup.ag/swap/v1/quote?inputMint=${mint}&outputMint=${USDC}&amount=${raw}&slippageBps=300`);
    if (r.status === 429) { await sleep(2000 * (i + 1)); continue; }
    const j = await r.json();
    return j.outAmount ? Number(j.outAmount) / 1e6 : null;
  }
  return null;
}

const mints = new Set();
for (const path of ["/onchain/networks/solana/trending_pools?page=1", "/onchain/networks/solana/trending_pools?page=2", "/onchain/networks/solana/pools?page=1", "/onchain/networks/solana/pools?page=2"]) {
  const j = await cg(path);
  for (const p of j.data) {
    const base = p.relationships.base_token.data.id.replace("solana_", "");
    if (!SKIP.has(base)) mints.add(base);
  }
}

const tokens = [];
const list = [...mints];
for (let i = 0; i < list.length; i += 30) {
  const j = await cg(`/onchain/networks/solana/tokens/multi/${list.slice(i, i + 30).join(",")}`);
  for (const t of j.data) {
    const a = t.attributes;
    const price = Number(a.price_usd), reserve = Number(a.total_reserve_in_usd);
    if (price > 0 && reserve > 1_000) tokens.push({ mint: a.address, symbol: a.symbol, price, reserve, decimals: a.decimals });
  }
}

const rows = [];
for (const t of tokens) {
  for (const size of SIZES) {
    if (size > t.reserve * 2) continue; // far past the pool: both sides just say "trapped"
    const raw = BigInt(Math.floor((size / t.price) * 10 ** Math.min(t.decimals, 9))) * 10n ** BigInt(Math.max(0, t.decimals - 9));
    const q = await quote(t.mint, raw.toString());
    await sleep(250);
    if (q == null) continue;
    const m = model(size, t.reserve);
    rows.push({ symbol: t.symbol, mint: t.mint, reserveUsd: Math.round(t.reserve), sizeUsd: size, modelUsd: +m.toFixed(2), quoteUsd: +q.toFixed(2), gapPts: +((m - q) / size * 100).toFixed(2) });
  }
}

const abs = rows.map((r) => Math.abs(r.gapPts)).sort((a, b) => a - b);
const median = abs[Math.floor(abs.length / 2)];
const within = (pts) => rows.filter((r) => Math.abs(r.gapPts) <= pts).length;
const conservative = rows.filter((r) => r.gapPts <= 0.5).length;
const summary = {
  when: new Date().toISOString(),
  tokens: new Set(rows.map((r) => r.mint)).size,
  sales: rows.length,
  medianGapPts: median,
  within2Pts: within(2),
  within5Pts: within(5),
  modelAtOrBelowQuote: conservative,
};
mkdirSync("docs", { recursive: true });
writeFileSync("docs/model-accuracy.json", JSON.stringify({ summary, rows }, null, 1));
console.log(summary);
for (const size of SIZES) {
  const s = rows.filter((r) => r.sizeUsd === size);
  const a = s.map((r) => Math.abs(r.gapPts)).sort((x, y) => x - y);
  console.log(`$${size}: ${s.length} sales, median gap ${a[Math.floor(a.length / 2)]} pts, within 5 pts ${s.filter((r) => Math.abs(r.gapPts) <= 5).length}`);
}
