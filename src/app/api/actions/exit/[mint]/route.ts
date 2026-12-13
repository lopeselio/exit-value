import { actionError, actionJson, actionOptions } from "@/lib/actions";
import { maxSellWithin } from "@/lib/exit";
import { pct, usd } from "@/lib/format";
import { buildSell, usdToRaw } from "@/lib/orders";
import { isSolanaAddress } from "@/lib/report";
import { getHoldingRaw } from "@/lib/solana";
import { loadTokenReport } from "@/lib/token";

const WORDS = { A: "Wide-open exit", B: "Clear exit", C: "Narrow exit", D: "Hard to get out", F: "Trap" } as const;

/** Exit grade Blink: grade, real cost of selling, safe chunk size, and a button to sell that chunk. */
export async function GET(req: Request, ctx: RouteContext<"/api/actions/exit/[mint]">) {
  const { mint } = await ctx.params;
  if (!isSolanaAddress(mint)) return actionError("Not a Solana token address.");
  const t = await loadTokenReport(mint).catch(() => null);
  if (!t) return actionError("Couldn't load this token.", 404);

  const origin = new URL(req.url).origin;
  const chunk = Math.max(1, Math.floor(maxSellWithin(t.depthUsd)));
  const tenK = t.ladder.find((s) => s.sizeUsd === 10_000);
  const tenKLine = tenK?.loss != null ? `Selling $10K costs ${pct(tenK.loss)}.` : "No route for a $10K sale.";
  const traps = t.checks.filter((c) => c.severity === "bad").map((c) => c.label);

  return actionJson({
    type: "action",
    icon: `${origin}/api/actions/exit/${mint}/card`,
    title: `${t.symbol}: exit grade ${t.grade} (${t.score}/100)`,
    description: [
      `${WORDS[t.grade]}. ${tenKLine} Largest sale under 2% impact: ${usd(chunk)}.`,
      traps.length ? `Red flags: ${traps.join(", ")}.` : "",
      "Data by CoinGecko API. Sells route through Jupiter.",
    ]
      .filter(Boolean)
      .join(" "),
    label: `Sell ${usd(chunk)}`,
    links: {
      actions: [
        { type: "transaction", label: `Sell safe chunk (${usd(chunk)})`, href: `/api/actions/exit/${mint}?usd=${chunk}` },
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
  const usdWanted = Number(new URL(req.url).searchParams.get("usd"));
  const { account } = (await req.json().catch(() => ({}))) as { account?: string };
  if (!isSolanaAddress(mint) || !account || !isSolanaAddress(account)) return actionError("Bad wallet or token address.");
  if (!(usdWanted > 0)) return actionError("Enter an amount in USD.");

  const t = await loadTokenReport(mint).catch(() => null);
  if (!t || !(t.priceUsd > 0)) return actionError("Couldn't price this token.");
  const held = await getHoldingRaw(account, mint).catch(() => BigInt(0));
  if (held === BigInt(0)) return actionError(`This wallet holds no ${t.symbol}.`);

  const raw = usdToRaw(usdWanted, t.priceUsd, t.decimals, held);
  try {
    const sell = await buildSell(account, mint, raw);
    const chunk = maxSellWithin(t.depthUsd);
    const markUsd = (Number(raw) / 10 ** t.decimals) * t.priceUsd;
    const warn = usdWanted > chunk * 1.05 ? ` That's above the ${usd(chunk)} safe chunk, so expect a bigger price hit.` : "";
    return actionJson({
      type: "transaction",
      transaction: sell.transaction,
      message: `Selling ${usd(markUsd)} of ${t.symbol} for about ${usd(sell.outUsd)} USDC (${pct(Math.max(0, 1 - sell.outUsd / markUsd))} below market).${warn}`,
    });
  } catch (e) {
    return actionError((e as Error).message);
  }
}

export const OPTIONS = actionOptions;
