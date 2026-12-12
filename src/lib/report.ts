import "server-only";
import { getSolanaBalances, getSolanaPnl, type TokenPnl } from "./coingecko";
import { applyQuote, buildPosition, STABLES, summarize, type Report } from "./exit";
import { quoteSellToUsdc, WSOL } from "./jupiter";

const QUOTED = 8; // biggest positions get a live Jupiter quote

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const isSolanaAddress = (a: string) => BASE58.test(a);

export async function loadReport(wallet: string, opts: { quotes?: boolean } = {}): Promise<Report> {
  const [balances, pnl] = await Promise.all([
    getSolanaBalances(wallet),
    getSolanaPnl(wallet).catch(() => null), // PnL is a nice-to-have
  ]);

  const pnlByToken = new Map<string, TokenPnl>((pnl?.token_stats ?? []).map((t) => [t.address, t]));
  let positions = balances.balances
    .filter((b) => b.network === "solana")
    .map((b) => buildPosition(b, pnlByToken.get(b.address)));

  if (opts.quotes ?? true) {
    const targets = new Set(
      [...positions].filter((p) => p.markUsd > 0 && !STABLES.has(p.address)).sort((a, b) => b.markUsd - a.markUsd).slice(0, QUOTED).map((p) => p.address),
    );
    positions = await Promise.all(
      positions.map(async (p) => (targets.has(p.address) ? applyQuote(p, await quoteSellToUsdc(p.native ? WSOL : p.address, p.rawAmount)) : p)),
    );
  }

  const realized = pnl ? Number(pnl.total_realized_pnl_usd) : NaN;
  return summarize(wallet, positions, balances.total_holdings, Number.isFinite(realized) ? realized : null);
}
