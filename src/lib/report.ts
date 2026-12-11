import "server-only";
import { getSolanaBalances, getSolanaPnl, type TokenPnl } from "./coingecko";
import { buildPosition, summarize, type Report } from "./exit";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const isSolanaAddress = (a: string) => BASE58.test(a);

export async function loadReport(wallet: string): Promise<Report> {
  const [balances, pnl] = await Promise.all([
    getSolanaBalances(wallet),
    getSolanaPnl(wallet).catch(() => null), // PnL is a nice-to-have
  ]);

  const pnlByToken = new Map<string, TokenPnl>((pnl?.token_stats ?? []).map((t) => [t.address, t]));
  const positions = balances.balances
    .filter((b) => b.network === "solana")
    .map((b) => buildPosition(b, pnlByToken.get(b.address)));

  const realized = pnl ? Number(pnl.total_realized_pnl_usd) : NaN;
  return summarize(wallet, positions, balances.total_holdings, Number.isFinite(realized) ? realized : null);
}
