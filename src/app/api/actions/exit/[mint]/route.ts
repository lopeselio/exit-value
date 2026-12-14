import { actionError, actionJson, actionOptions } from "@/lib/actions";
import { exitValue, maxSellWithin } from "@/lib/exit";
import { pct, usd } from "@/lib/format";
import { buildSell, usdToRaw } from "@/lib/orders";
import { isSolanaAddress } from "@/lib/report";
import { getHoldingRaw } from "@/lib/solana";
import { loadStockExits, type StockExit } from "@/lib/stocks";
import { loadTokenReport } from "@/lib/token";

const WORDS = { A: "Wide-open exit", B: "Clear exit", C: "Narrow exit", D: "Hard to get out", F: "Trap" } as const;

/** The tokenized stock to exit into: the one asked for, or the one with the deepest Solana pools. */
async function pickStock(into: string | null): Promise<StockExit | undefined> {
  const stocks = await loadStockExits().catch(() => []);
  if (into) return stocks.find((s) => s.mint === into);
  return [...stocks].sort((a, b) => b.liquidityUsd - a.liquidityUsd)[0];
}

/** Way-back cost: what selling `usdAmount` of the stock on Solana would lose at today's liquidity. */
const wayBack = (s: StockExit, usdAmount: number) => (usdAmount > 0 ? Math.max(0, 1 - exitValue(usdAmount, s.liquidityUsd) / usdAmount) : 0);

/**
 * Exit grade Blink: grade, real cost of selling, safe chunk size, and buttons to sell that chunk into USDC or swap it
 * into a tokenized stock. `?into=<stock mint>` makes it an "exit into this stock" Blink.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/actions/exit/[mint]">) {
  const { mint } = await ctx.params;
  if (!isSolanaAddress(mint)) return actionError("Not a Solana token address.");
  const into = new URL(req.url).searchParams.get("into");
  if (into && !isSolanaAddress(into)) return actionError("Not a tokenized stock address.");
  const [t, stock] = await Promise.all([loadTokenReport(mint).catch(() => null), pickStock(into)]);
  if (!t) return actionError("Couldn't load this token.", 404);
  if (into && !stock) return actionError("That isn't a tokenized stock we can price.");

  const origin = new URL(req.url).origin;
  const chunk = Math.max(1, Math.floor(maxSellWithin(t.depthUsd)));
  const tenK = t.ladder.find((s) => s.sizeUsd === 10_000);
  const tenKLine = tenK?.loss != null ? `Selling $10K costs ${pct(tenK.loss)}.` : "No route for a $10K sale.";
  const traps = t.checks.filter((c) => c.severity === "bad").map((c) => c.label);

  const stockLine = stock
    ? `Or swap it into ${stock.symbol} (${stock.name.replace(/ xStock$/i, "")}): selling ${usd(chunk)} of ${stock.symbol} back on Solana later costs about ${pct(wayBack(stock, chunk))}.`
    : "";
  const intoAction = stock && {
    type: "transaction",
    label: `Swap ${usd(chunk)} into ${stock.symbol}`,
    href: `/api/actions/exit/${mint}?usd=${chunk}&into=${stock.mint}`,
  };

  return actionJson({
    type: "action",
    icon: `${origin}/api/actions/exit/${mint}/card`,
    title: into && stock ? `Exit ${t.symbol} into ${stock.symbol}` : `${t.symbol}: exit grade ${t.grade} (${t.score}/100)`,
    description: [
      `${WORDS[t.grade]}. ${tenKLine} Largest sale under 2% impact: ${usd(chunk)}.`,
      stockLine,
      traps.length ? `Red flags: ${traps.join(", ")}.` : "",
      "Data by CoinGecko API. Swaps route through Jupiter.",
    ]
      .filter(Boolean)
      .join(" "),
    label: `Sell ${usd(chunk)}`,
    links: {
      actions: [
        ...(into && intoAction ? [intoAction] : []),
        { type: "transaction", label: `Sell safe chunk (${usd(chunk)})`, href: `/api/actions/exit/${mint}?usd=${chunk}` },
        ...(!into && intoAction ? [intoAction] : []),
        {
          type: "transaction",
          label: "Sell",
          href: `/api/actions/exit/${mint}?usd={amount}`,
          parameters: [{ name: "amount", label: "USD amount to sell", type: "number", required: true, min: 1 }],
        },
        { type: "external-link", label: "Full exit report", href: `${origin}/token/${mint}` },
      ],
    },
  });
}

/** Build the sell transaction for the wallet that clicked. Capped at what it holds. */
export async function POST(req: Request, ctx: RouteContext<"/api/actions/exit/[mint]">) {
  const { mint } = await ctx.params;
  const params = new URL(req.url).searchParams;
  const usdWanted = Number(params.get("usd"));
  const into = params.get("into");
  const { account } = (await req.json().catch(() => ({}))) as { account?: string };
  if (!isSolanaAddress(mint) || !account || !isSolanaAddress(account)) return actionError("Bad wallet or token address.");
  if (!(usdWanted > 0)) return actionError("Enter an amount in USD.");

  const stock = into ? await pickStock(into) : undefined;
  if (into && !stock) return actionError("That isn't a tokenized stock we can price.");
  const t = await loadTokenReport(mint).catch(() => null);
  if (!t || !(t.priceUsd > 0)) return actionError("Couldn't price this token.");
  const held = await getHoldingRaw(account, mint).catch(() => BigInt(0));
  if (held === BigInt(0)) return actionError(`This wallet holds no ${t.symbol}.`);

  const raw = usdToRaw(usdWanted, t.priceUsd, t.decimals, held);
  try {
    const sell = await buildSell(account, mint, raw, stock && { mint: stock.mint, decimals: stock.decimals, priceUsd: stock.priceUsd });
    const chunk = maxSellWithin(t.depthUsd);
    const markUsd = (Number(raw) / 10 ** t.decimals) * t.priceUsd;
    const warn = usdWanted > chunk * 1.05 ? ` That's above the ${usd(chunk)} safe chunk, so expect a bigger price hit.` : "";
    return actionJson({
      type: "transaction",
      transaction: sell.transaction,
      message: stock
        ? `Swapping ${usd(markUsd)} of ${t.symbol} for ${sell.outUnits.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${stock.symbol}, worth about ${usd(sell.outUsd)} (${pct(Math.max(0, 1 - sell.outUsd / markUsd))} below market). Selling it back on Solana later costs about ${pct(wayBack(stock, sell.outUsd))}.${warn}`
        : `Selling ${usd(markUsd)} of ${t.symbol} for about ${usd(sell.outUsd)} USDC (${pct(Math.max(0, 1 - sell.outUsd / markUsd))} below market).${warn}`,
    });
  } catch (e) {
    return actionError((e as Error).message);
  }
}

export const OPTIONS = actionOptions;
