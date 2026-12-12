import "server-only";
import { getSolanaBalances, getTokenPrices, getWalletTransfers, type Transfer } from "./coingecko";
import { getMintExtensions, getTokenAccounts } from "./solana";

export interface BackDoor {
  kind: "delegate" | "permanent-delegate" | "transfer-fee" | "transfer-hook" | "pausable";
  mint: string;
  symbol: string;
  who: string | null;
  atRiskUsd: number;
  detail: string;
}

export interface FakeExit {
  lookalike: string;
  mimics: string;
  firstSeen: string;
  symbol: string;
  youPaidIt: boolean; // you already sent funds to the look-alike
}

export interface Safety {
  backDoors: BackDoor[];
  fakeExits: FakeExit[];
  scannedAccounts: number;
  scannedTransfers: number;
  errors: string[];
}

const looksAlike = (a: string, b: string) => a !== b && a.slice(0, 4) === b.slice(0, 4) && a.slice(-4) === b.slice(-4);

/**
 * Address poisoning: scammers send dust from an address that matches the first and last
 * characters of someone you pay, hoping you copy it from your history next time.
 */
export function findFakeExits(wallet: string, transfers: Transfer[]): FakeExit[] {
  const paid = new Set(transfers.filter((t) => t.direction === "out").map((t) => t.to_address));
  const counterparties = new Set(transfers.flatMap((t) => [t.from_address, t.to_address]).filter((a) => a !== wallet));
  const found = new Map<string, FakeExit>();
  for (const real of paid) {
    for (const other of counterparties) {
      if (!looksAlike(other, real) || found.has(other)) continue;
      const seen = transfers.filter((t) => t.from_address === other || t.to_address === other);
      const first = seen.reduce((m, t) => (t.block_timestamp < m ? t.block_timestamp : m), seen[0]?.block_timestamp ?? "");
      found.set(other, {
        lookalike: other,
        mimics: real,
        firstSeen: first,
        symbol: seen[0]?.symbol ?? "",
        // You sent to the look-alike after already paying the real address: the classic poisoned payment.
        youPaidIt: seen.some((t) => t.direction === "out" && t.to_address === other && paidBefore(transfers, real, t.block_timestamp)),
      });
    }
  }
  return [...found.values()];
}

// Was the real address paid before this moment?
function paidBefore(transfers: Transfer[], real: string, at: string) {
  return transfers.some((t) => t.direction === "out" && t.to_address === real && t.block_timestamp < at);
}

export async function loadSafety(wallet: string): Promise<Safety> {
  const errors: string[] = [];
  const [accounts, transfers, balances] = await Promise.all([
    getTokenAccounts(wallet).catch(() => {
      errors.push("Couldn't read token accounts from Solana RPC.");
      return [];
    }),
    getWalletTransfers(wallet).catch(() => {
      errors.push("Couldn't read transfers from CoinGecko.");
      return [] as Transfer[];
    }),
    getSolanaBalances(wallet).catch(() => null),
  ]);

  const held = accounts.filter((a) => a.amount > 0);
  const t22Mints = [...new Set(held.filter((a) => a.program === "token-2022").map((a) => a.mint))];
  const delegated = held.filter((a) => a.delegate && a.delegatedAmount > 0);
  const priceMints = [...new Set([...delegated.map((a) => a.mint), ...t22Mints])];

  const [prices, exts] = await Promise.all([
    getTokenPrices(priceMints).catch(() => ({}) as Record<string, number>),
    getMintExtensions(t22Mints).catch(() => {
      errors.push("Couldn't read Token-2022 mint settings.");
      return [];
    }),
  ]);
  const symbols = new Map(transfers.map((t) => [t.token_address, t.symbol]));
  for (const b of balances?.balances ?? []) symbols.set(b.address, b.symbol);
  const sym = (m: string) => symbols.get(m) ?? `${m.slice(0, 4)}…`;
  const valueOf = (mint: string, amt: number) => (prices[mint] ?? 0) * amt;

  const backDoors: BackDoor[] = delegated.map((a) => ({
    kind: "delegate",
    mint: a.mint,
    symbol: sym(a.mint),
    who: a.delegate,
    atRiskUsd: valueOf(a.mint, Math.min(a.delegatedAmount, a.amount)),
    detail: `Approved to move up to ${a.delegatedAmount.toLocaleString("en-US", { maximumFractionDigits: 4 })} tokens from your account without asking.`,
  }));

  for (const e of exts) {
    const bal = held.filter((a) => a.mint === e.mint).reduce((s, a) => s + a.amount, 0);
    const v = valueOf(e.mint, bal);
    if (e.permanentDelegate)
      backDoors.push({ kind: "permanent-delegate", mint: e.mint, symbol: sym(e.mint), who: e.permanentDelegate, atRiskUsd: v, detail: "The issuer has a permanent delegate: it can move or burn your tokens at any time, and you can't revoke it." });
    if (e.transferFeeBps)
      backDoors.push({ kind: "transfer-fee", mint: e.mint, symbol: sym(e.mint), who: null, atRiskUsd: (v * e.transferFeeBps) / 10_000, detail: `Every transfer pays a ${(e.transferFeeBps / 100).toFixed(2)}% fee to the issuer, including the one when you sell.` });
    if (e.transferHook)
      backDoors.push({ kind: "transfer-hook", mint: e.mint, symbol: sym(e.mint), who: e.transferHook, atRiskUsd: v, detail: "Every transfer runs the issuer's own program, which can block or change your sale." });
    if (e.pausable)
      backDoors.push({ kind: "pausable", mint: e.mint, symbol: sym(e.mint), who: null, atRiskUsd: v, detail: "The issuer can pause all transfers, freezing every exit at once." });
  }

  return {
    backDoors: backDoors.sort((a, b) => b.atRiskUsd - a.atRiskUsd),
    fakeExits: findFakeExits(wallet, transfers),
    scannedAccounts: accounts.length,
    scannedTransfers: transfers.length,
    errors,
  };
}
