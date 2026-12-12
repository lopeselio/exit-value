import type { NextRequest } from "next/server";
import { isSolanaAddress, loadReport } from "@/lib/report";

const cell = (v: string | number | null) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The wallet's exit report as CSV, for spreadsheets and tax prep. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/wallet/[address]/csv">) {
  const { address } = await ctx.params;
  if (!isSolanaAddress(address)) return new Response("invalid address", { status: 400 });
  const r = await loadReport(address);
  const header = ["token", "mint", "balance", "displayed_usd", "pool_liquidity_usd", "exit_usd", "haircut_pct", "exit_source", "tier", "clean_sell_2pct_usd", "unrealized_pnl_at_mark_usd", "unrealized_pnl_at_exit_usd"];
  const rows = r.positions.map((p) => [
    p.symbol, p.address, p.balance, p.markUsd.toFixed(2), p.reserveUsd.toFixed(2), p.exitUsd.toFixed(2),
    (p.haircut * 100).toFixed(2), p.source, p.tier, Number.isFinite(p.maxCleanSellUsd) ? p.maxCleanSellUsd.toFixed(2) : "",
    p.unrealizedAtMark?.toFixed(2) ?? null, p.unrealizedAtExit?.toFixed(2) ?? null,
  ]);
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\n");
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="exit-value-${address.slice(0, 6)}.csv"`,
    },
  });
}
