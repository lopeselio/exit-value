import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { buildChunk, ChunkError } from "@/lib/chunk";
import { lossForSale } from "@/lib/jupiter";
import { loadDefi } from "@/lib/defi";
import { scanDrains } from "@/lib/drains";
import { exitValue } from "@/lib/exit";
import { isSolanaAddress, loadReport } from "@/lib/report";
import { loadRescue } from "@/lib/rescue";
import { simulateSwap } from "@/lib/solana";
import { loadStockExits } from "@/lib/stocks";
import { loadTokenReport } from "@/lib/token";

/**
 * Exit Value as an MCP server: tools a trading agent calls before it buys, while it holds, and when it sells.
 * Read-only except plan_exit, which returns an unsigned transaction for the agent's own wallet to sign.
 * Connect any MCP client to https://exit-value-seven.vercel.app/api/mcp.
 */
const ATTRIBUTION = "Data by CoinGecko API (https://www.coingecko.com/en/api). Sell routes by Jupiter.";
const address = z.string().refine(isSolanaAddress, "Not a Solana address");
const round = (n: number, d = 2) => (Number.isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : null);
const pct = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? null : round(x * 100, 1));
const READ = { readOnlyHint: true, openWorldHint: true } as const;

function ok(summary: string, data: unknown) {
  return { content: [{ type: "text" as const, text: `${summary}\n\n${JSON.stringify({ ...(data as object), source: ATTRIBUTION }, null, 1)}` }] };
}
function fail(e: unknown) {
  return { isError: true, content: [{ type: "text" as const, text: (e as Error).message || "Something went wrong." }] };
}
async function run<T>(fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (e) {
    return fail(e);
  }
}

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      "defi_positions",
      {
        title: "Loans and liquidity positions at exit value",
        description:
          "A Solana wallet's lending loans and liquidity positions, valued at what the tokens inside would really sell for. Loans: collateral at the protocol's oracle price vs. sold now, loan-to-value both ways, and liquidation headroom at exit value (negative means past the liquidation line once the collateral has to be sold). Liquidity positions: on paper vs. withdrawn and sold.",
        inputSchema: z.object({ wallet: address.describe("Wallet address") }),
        annotations: READ,
      },
      ({ wallet }) =>
        run(async () => {
          const d = await loadDefi(wallet);
          const atRisk = d.loans.filter((l) => l.bufferAtExit <= 0).length;
          const lpPaper = d.lps.reduce((s, p) => s + p.markUsd, 0), lpExit = d.lps.reduce((s, p) => s + p.exitUsd, 0);
          return ok(
            [
              d.loans.length ? `${d.loans.length} loan(s)${atRisk ? `, ${atRisk} past the liquidation line at exit value` : ""}.` : "No loans found.",
              d.lps.length ? `${d.lps.length} liquidity position(s): $${Math.round(lpPaper).toLocaleString("en-US")} on paper, about $${Math.round(lpExit).toLocaleString("en-US")} if withdrawn and sold.` : "No liquidity positions found.",
              d.unavailable.length ? `Couldn't read: ${d.unavailable.join(", ")}.` : "",
            ].filter(Boolean).join(" "),
            {
              wallet,
              loans: d.loans.map((l) => ({
                protocol: l.protocol,
                kind: l.kind,
                obligation: l.obligation,
                collateral: l.collateral.map((c) => ({ mint: c.mint, symbol: c.symbol, amount: c.amount, atOracleUsd: round(c.markUsd, 0), ifSoldUsd: round(c.exitUsd, 0), priced: c.how })),
                debt: l.debt.map((x) => ({ mint: x.mint, symbol: x.symbol, amount: x.amount, usd: round(x.usd, 0) })),
                ltvPct: pct(l.ltvAtPrice),
                ltvAtExitPct: pct(l.ltvAtExit),
                liquidationLtvPct: pct(l.liquidationLtv),
                headroomPct: pct(l.bufferAtPrice),
                headroomAtExitPct: pct(l.bufferAtExit),
                keepAfterRepayUsd: round(l.netAtExit, 0),
              })),
              liquidity: d.lps.map((p) => ({
                protocol: p.protocol,
                position: p.id,
                pool: p.pool,
                name: p.name,
                inRange: p.inRange,
                tokens: p.legs.map((l) => ({ mint: l.mint, symbol: l.symbol, amount: l.amount, onPaperUsd: round(l.markUsd, 0), ifSoldUsd: round(l.exitUsd, 0) })),
                onPaperUsd: round(p.markUsd, 0),
                ifWithdrawnAndSoldUsd: round(p.exitUsd, 0),
              })),
              unavailable: d.unavailable,
            },
          );
        }),
    );

    server.registerTool(
      "can_i_sell",
      {
        title: "Can I sell this token?",
        description:
          "Check a Solana token's exit before buying or sizing a position: grade A-F, the largest sale under 2% price impact, the size where a sale first loses over 10%, live Jupiter quotes for a ladder of sizes, and warnings (thin pools, mint/freeze authority, transfer fees, holder overhang). Pass usd to get the estimated loss for that sale size.",
        inputSchema: z.object({ token: address.describe("Token mint address"), usd: z.number().positive().optional().describe("Sale size in USD") }),
        annotations: READ,
      },
      ({ token, usd }) =>
        run(async () => {
          const t = await loadTokenReport(token);
          // A live quote for the exact size; the pool model only if the quote service is down.
          const quoted = usd ? await lossForSale(t.address, t.priceUsd, t.decimals, usd) : null;
          const lossAt = usd ? (quoted ?? 1 - exitValue(usd, t.depthUsd) / usd) : null;
          const lossText =
            lossAt == null
              ? ""
              : lossAt >= 1
                ? " Jupiter has no route for a sale that size: it can't be sold all at once."
                : ` Selling $${usd!.toLocaleString("en-US")} at once would lose about ${pct(lossAt)}% (${quoted != null ? "live Jupiter quote" : "pool model"}).`;
          const summary =
            `${t.symbol} exit grade ${t.grade} (${t.score}/100). Sells cleanly up to about $${Math.round(t.clean2pct).toLocaleString("en-US")}.` + lossText;
          return ok(summary, {
            token: t.address,
            symbol: t.symbol,
            priceUsd: t.priceUsd,
            grade: t.grade,
            score: t.score,
            marketCapUsd: round(t.mcapUsd, 0),
            liquidityUsd: round(t.reserveUsd, 0),
            cleanSellUsd: round(t.clean2pct, 0),
            breaksAtUsd: t.breakUsd,
            estimatedLossPct: pct(lossAt),
            lossSource: usd ? (quoted != null ? "jupiter-quote" : "pool-model") : null,
            ladder: t.ladder.map((s) => ({ sellUsd: s.sizeUsd, getUsd: s.outUsd == null ? null : round(s.outUsd, 0), lossPct: pct(s.loss) })),
            warnings: t.checks.filter((c) => c.severity !== "ok").map((c) => `${c.label}: ${c.detail}`),
            token2022: t.token2022,
          });
        }),
    );

    server.registerTool(
      "exit_value",
      {
        title: "Wallet exit value",
        description:
          "What a Solana wallet would actually fetch if it sold everything, not the last-trade value wallets show. Big positions get live Jupiter quotes; the rest use CoinGecko pool liquidity. Returns totals and each position's exit value, loss and tier (liquid, thin, trapped).",
        inputSchema: z.object({ wallet: address.describe("Wallet address") }),
        annotations: READ,
      },
      ({ wallet }) =>
        run(async () => {
          const r = await loadReport(wallet, { quotes: true });
          return ok(
            `On paper $${Math.round(r.markTotal).toLocaleString("en-US")}; sold today about $${Math.round(r.exitTotal).toLocaleString("en-US")} (${pct(r.haircut)}% lost on the way out).`,
            {
              wallet: r.wallet,
              displayedUsd: round(r.markTotal, 0),
              exitUsd: round(r.exitTotal, 0),
              lostPct: pct(r.haircut),
              trappedUsd: round(r.trappedUsd, 0),
              positions: r.positions.slice(0, 20).map((p) => ({
                token: p.address,
                symbol: p.symbol,
                displayedUsd: round(p.markUsd, 0),
                exitUsd: round(p.exitUsd, 0),
                lostPct: pct(p.haircut),
                tier: p.tier,
                cleanSellUsd: round(p.maxCleanSellUsd, 0),
                priced: p.source,
              })),
            },
          );
        }),
    );

    server.registerTool(
      "rescue_plan",
      {
        title: "Rescue plan",
        description:
          "For a wallet's thin or trapped positions: what dumping each one now fetches versus selling it in chunks the pool can absorb, the chunk size, how many chunks and over how many days.",
        inputSchema: z.object({ wallet: address.describe("Wallet address") }),
        annotations: READ,
      },
      ({ wallet }) =>
        run(async () => {
          const r = await loadRescue(wallet);
          return ok(
            `Dump now: $${Math.round(r.dumpUsd).toLocaleString("en-US")}. Sell slowly: $${Math.round(r.planUsd).toLocaleString("en-US")} (+$${Math.round(r.planUsd - r.dumpUsd).toLocaleString("en-US")}).`,
            {
              wallet: r.wallet,
              displayedUsd: round(r.markUsd, 0),
              dumpNowUsd: round(r.dumpUsd, 0),
              sellSlowlyUsd: round(r.planUsd, 0),
              positions: r.rows.map((x) => ({
                token: x.p.address,
                symbol: x.p.symbol,
                dumpNowUsd: round(x.dumpUsd, 0),
                sellSlowlyUsd: round(x.planUsd, 0),
                chunkUsd: round(x.chunkUsd, 0),
                chunks: x.chunks,
                days: Number.isFinite(x.days) ? round(x.days, 1) : null,
              })),
            },
          );
        }),
    );

    server.registerTool(
      "drain_watch",
      {
        title: "Drain watch",
        description:
          "Pools on PumpSwap and Meteora that had more than 10% of their liquidity pulled in the last 24 hours (draining: still time to leave; emptied: too late). Pass a token to check only its pools.",
        inputSchema: z.object({ token: address.optional().describe("Token mint address to filter by") }),
        annotations: READ,
      },
      ({ token }) =>
        run(async () => {
          const scan = await scanDrains();
          const hits = scan.drains.filter((d) => !token || d.mint === token).slice(0, 15);
          const summary = token
            ? hits.length
              ? `${hits.length} pool(s) for this token are being drained.`
              : `No drain seen on this token's pools among the ${scan.scanned} busiest pools scanned.`
            : `${scan.drains.filter((d) => d.status === "draining").length} pools draining, ${scan.drains.filter((d) => d.status === "emptied").length} emptied, of ${scan.scanned} scanned.`;
          return ok(summary, {
            scannedAt: new Date(scan.scannedAt).toISOString(),
            scanned: scan.scanned,
            pools: hits.map((d) => ({
              pool: d.pool,
              name: d.name,
              dex: d.dex,
              token: d.mint,
              status: d.status,
              liquidityUsd: round(d.reserveUsd, 0),
              pulledUsd: round(d.pulledUsd, 0),
              pulledPct: pct(d.pulledPct),
              lastPullAt: new Date(d.lastPullAt).toISOString(),
            })),
          });
        }),
    );

    server.registerTool(
      "list_stocks",
      {
        title: "Tokenized stocks on Solana",
        description:
          "Tokenized stocks (xStocks) with their Solana pool liquidity, the largest clean sale, and live losses for $10K and $100K sales. Use the mint as `into` for plan_exit.",
        inputSchema: z.object({}),
        annotations: READ,
      },
      () =>
        run(async () => {
          const s = await loadStockExits();
          return ok(`${s.length} tokenized stocks.`, {
            stocks: s.map((x) => ({
              symbol: x.symbol,
              name: x.name,
              mint: x.mint,
              priceUsd: x.priceUsd,
              liquidityUsd: round(x.liquidityUsd, 0),
              cleanSellUsd: round(x.cleanChunkUsd, 0),
              loss10kPct: pct(x.loss10k),
              loss100kPct: pct(x.loss100k),
            })),
          });
        }),
    );

    server.registerTool(
      "plan_exit",
      {
        title: "Plan a safe exit chunk",
        description:
          "Build an unsigned Jupiter swap that sells one safe chunk (under 2% price impact) of a token from the wallet, into USDC or into a tokenized stock (into = stock mint from list_stocks). Returns a base64 transaction for the wallet's owner to sign; nothing is signed or sent here. Run preview_transaction first to see what it would do.",
        inputSchema: z.object({
          wallet: address.describe("Wallet that holds the token and will sign"),
          token: address.describe("Token mint to sell"),
          usd: z.number().positive().optional().describe("How much to sell in USD; capped at the safe chunk"),
          into: address.optional().describe("Tokenized stock mint to receive instead of USDC"),
        }),
        annotations: { readOnlyHint: true, openWorldHint: true },
      },
      ({ wallet, token, usd, into }) =>
        run(async () => {
          try {
            const c = await buildChunk(wallet, token, usd, into);
            const target = c.into ? `${round(c.into.units, 4)} ${c.into.symbol}` : `$${Math.round(c.outUsd).toLocaleString("en-US")} USDC`;
            return ok(`Sell $${Math.round(c.sellUsd).toLocaleString("en-US")} of ${c.symbol} for about ${target} (${pct(c.lossPct)}% below market). Unsigned; sign in the wallet.`, {
              transaction: c.transaction,
              symbol: c.symbol,
              sellUsd: round(c.sellUsd, 2),
              getUsd: round(c.outUsd, 2),
              lossPct: pct(c.lossPct),
              safeChunkUsd: round(c.chunkUsd, 0),
              into: c.into && { symbol: c.into.symbol, mint: c.into.mint, units: c.into.units, sellBackLossPct: pct(c.into.sellBackLossPct) },
              note: "Quote holds about a minute; slippage capped at 3%.",
            });
          } catch (e) {
            if (e instanceof ChunkError) return fail(e);
            throw e;
          }
        }),
    );

    server.registerTool(
      "preview_transaction",
      {
        title: "Preview a transaction on mainnet",
        description:
          "Simulate an unsigned base64 transaction (e.g. from plan_exit) against live Solana mainnet state: whether it would go through, the wallet's token balance changes and the network fee. Nothing is signed or sent.",
        inputSchema: z.object({ transaction: z.string().min(1).describe("Base64 transaction"), wallet: address.describe("Wallet that would sign it") }),
        annotations: READ,
      },
      ({ transaction, wallet }) =>
        run(async () => {
          const p = await simulateSwap(transaction, wallet);
          return ok(p.ok ? "Simulated on mainnet: it would go through." : `Simulated on mainnet: it would fail. ${p.error ?? ""}`, p);
        }),
    );
  },
  { serverInfo: { name: "exit-value", version: "1.0.0" } },
);

/** Optional shared key: when EXIT_VALUE_MCP_KEY is set, clients must send it as a bearer token. */
async function guarded(req: Request) {
  const key = process.env.EXIT_VALUE_MCP_KEY;
  if (key && req.headers.get("authorization") !== `Bearer ${key}`) {
    return Response.json({ error: "Missing or wrong bearer token." }, { status: 401 });
  }
  return handler(req);
}

export { guarded as GET, guarded as POST, guarded as DELETE };
