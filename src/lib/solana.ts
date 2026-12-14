import "server-only";
import { cacheLife } from "next/cache";

const RPC = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`Solana RPC ${res.status}`);
  const j = (await res.json()) as { result?: T; error?: { message: string } };
  if (j.error || j.result === undefined) throw new Error(j.error?.message ?? "Solana RPC error");
  return j.result;
}

export interface TokenAccount {
  pubkey: string;
  program: "spl" | "token-2022";
  mint: string;
  amount: number; // ui amount
  decimals: number;
  delegate: string | null;
  delegatedAmount: number;
}

interface ParsedAccount {
  pubkey: string;
  account: {
    data: {
      parsed: {
        info: {
          mint: string;
          tokenAmount: { uiAmount: number | null; decimals: number };
          delegate?: string;
          delegatedAmount?: { uiAmount: number | null };
        };
      };
    };
  };
}

/** Every SPL and Token-2022 account a wallet owns, with any delegate approval. */
export async function getTokenAccounts(owner: string): Promise<TokenAccount[]> {
  "use cache";
  cacheLife("minutes");
  const [spl, t22] = await Promise.all(
    [TOKEN_PROGRAM, TOKEN_2022_PROGRAM].map((programId) =>
      rpc<{ value: ParsedAccount[] }>("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]).catch(
        () => ({ value: [] as ParsedAccount[] }),
      ),
    ),
  );
  const map = (accs: ParsedAccount[], program: TokenAccount["program"]) =>
    accs.map((a) => {
      const i = a.account.data.parsed.info;
      return {
        pubkey: a.pubkey,
        program,
        mint: i.mint,
        amount: i.tokenAmount.uiAmount ?? 0,
        decimals: i.tokenAmount.decimals,
        delegate: i.delegate ?? null,
        delegatedAmount: i.delegatedAmount?.uiAmount ?? 0,
      };
    });
  return [...map(spl.value, "spl"), ...map(t22.value, "token-2022")];
}

export interface MintExtensions {
  mint: string;
  permanentDelegate: string | null;
  transferFeeBps: number | null;
  transferHook: string | null;
  pausable: boolean;
  token2022: boolean;
  freezeAuthority: string | null;
  mintAuthority: string | null;
}

/** Token-2022 mint extensions that can block or tax an exit. */
export async function getMintExtensions(mints: string[]): Promise<MintExtensions[]> {
  "use cache";
  cacheLife("hours");
  if (mints.length === 0) return [];
  const r = await rpc<{ value: ({ owner?: string; data: { parsed?: { info?: { freezeAuthority?: string | null; mintAuthority?: string | null; extensions?: { extension: string; state: Record<string, unknown> }[] } } } } | null)[] }>(
    "getMultipleAccounts",
    [mints.slice(0, 100), { encoding: "jsonParsed" }],
  );
  return r.value.map((acc, i) => {
    const ext = acc?.data?.parsed?.info?.extensions ?? [];
    const find = (name: string) => ext.find((e) => e.extension === name)?.state;
    const fee = find("transferFeeConfig") as { newerTransferFee?: { transferFeeBasisPoints?: number } } | undefined;
    const pd = find("permanentDelegate") as { delegate?: string | null } | undefined;
    const hook = find("transferHook") as { programId?: string | null } | undefined;
    return {
      mint: mints[i],
      permanentDelegate: pd?.delegate ?? null,
      transferFeeBps: fee?.newerTransferFee?.transferFeeBasisPoints ?? null,
      transferHook: hook?.programId ?? null,
      pausable: Boolean(find("pausableConfig")),
      token2022: acc?.owner === TOKEN_2022_PROGRAM,
      freezeAuthority: acc?.data?.parsed?.info?.freezeAuthority ?? null,
      mintAuthority: acc?.data?.parsed?.info?.mintAuthority ?? null,
    };
  });
}

/** Live (uncached) raw balance of one mint in a wallet, summed across its token accounts. */
export async function getHoldingRaw(owner: string, mint: string): Promise<bigint> {
  const r = await rpc<{ value: { account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } } }[] }>(
    "getTokenAccountsByOwner",
    [owner, { mint }, { encoding: "jsonParsed" }],
  );
  return r.value.reduce((s, a) => s + BigInt(a.account.data.parsed.info.tokenAmount.amount), BigInt(0));
}

/** Submit a wallet-signed mainnet transaction. Returns its signature. */
export async function sendSignedTransaction(signedBase64: string): Promise<string> {
  return rpc<string>("sendTransaction", [signedBase64, { encoding: "base64", maxRetries: 5, preflightCommitment: "confirmed" }]);
}

export interface SwapPreview {
  ok: boolean;
  /** Why it would fail, in plain words, when ok is false. */
  error?: string;
  feeSol: number;
  /** The wallet's token balances that the swap changes, before and after. */
  changes: { mint: string; before: number; after: number }[];
}

/**
 * Dry-run an unsigned transaction against current mainnet state with simulateTransaction: no signature, nothing
 * sent. Returns whether it would go through and how it would change the owner's token balances.
 */
export async function simulateSwap(transaction: string, owner: string): Promise<SwapPreview> {
  type Bal = { owner?: string; mint: string; uiTokenAmount: { uiAmount: number | null } };
  const r = await rpc<{
    value: { err: unknown; fee?: number | null; logs?: string[] | null; preTokenBalances?: Bal[] | null; postTokenBalances?: Bal[] | null };
  }>("simulateTransaction", [transaction, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" }]);
  const v = r.value;
  const mine = (b?: Bal[] | null) =>
    new Map((b ?? []).filter((x) => x.owner === owner).map((x) => [x.mint, x.uiTokenAmount.uiAmount ?? 0] as const));
  const pre = mine(v.preTokenBalances), post = mine(v.postTokenBalances);
  const changes = [...new Set([...pre.keys(), ...post.keys()])]
    .map((mint) => ({ mint, before: pre.get(mint) ?? 0, after: post.get(mint) ?? 0 }))
    .filter((c) => c.before !== c.after);
  let error: string | undefined;
  if (v.err) {
    const e = JSON.stringify(v.err);
    error = /InvalidAccountForFee|AccountNotFound/.test(e)
      ? "This wallet has no SOL to pay the network fee."
      : /InsufficientFunds|insufficient/i.test(e + (v.logs ?? []).join(" "))
        ? "Not enough balance for this swap."
        : /0x1771|SlippageToleranceExceeded/.test(e + (v.logs ?? []).join(" "))
          ? "The price moved past the 3% slippage cap. Get a fresh quote."
          : `Solana would reject it: ${e}`;
  }
  return { ok: !v.err, error, feeSol: (v.fee ?? 5000) / 1e9, changes };
}
