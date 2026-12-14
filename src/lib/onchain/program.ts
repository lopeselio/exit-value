import "server-only";
import { AnchorProvider, BN, Program } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, type VersionedTransaction } from "@solana/web3.js";
import type { TokenReport } from "../token";
import idl from "./exit_value.json";
import type { ExitValue } from "./exit_value";

export const PROGRAM_ID = new PublicKey(idl.address);
export const CLUSTER = "devnet";
export const CURVE_SIZES_USD = [100, 1_000, 10_000, 50_000, 250_000, 1_000_000];
export const NO_ROUTE = 65_535;
export const FLAGS = { freeze: 1, mint: 2, permanentDelegate: 4, transferFee: 8, honeypot: 16 };
export const explorer = (kind: "tx" | "address", id: string) => `https://explorer.solana.com/${kind}/${id}?cluster=devnet`;

const connection = new Connection(process.env.SOLANA_DEVNET_RPC_URL ?? "https://api.devnet.solana.com", "confirmed");

function authority(): Keypair {
  const raw = process.env.EXIT_ORACLE_SECRET;
  if (!raw) throw new Error("EXIT_ORACLE_SECRET is not set");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw) as number[]));
}

/** Anchor program signed by the oracle authority (server only). Readers don't need the key. */
function program(signer?: Keypair): Program<ExitValue> {
  const wallet = {
    publicKey: signer?.publicKey ?? PublicKey.default,
    async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
      const kp = signer;
      if (!kp) throw new Error("Read-only program can't sign");
      if (tx instanceof Transaction) tx.partialSign(kp);
      else tx.sign([kp]);
      return tx;
    },
    async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
      return Promise.all(txs.map((t) => this.signTransaction(t)));
    },
  };
  return new Program<ExitValue>(idl as ExitValue, new AnchorProvider(connection, wallet, { commitment: "confirmed" }));
}

export const pda = {
  config: () => PublicKey.findProgramAddressSync([Buffer.from("config")], PROGRAM_ID)[0],
  exitPrice: (mint: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("exit"), mint.toBuffer()], PROGRAM_ID)[0],
  market: (id: number | bigint) => {
    const b = Buffer.alloc(8);
    b.writeBigUInt64LE(BigInt(id));
    return PublicKey.findProgramAddressSync([Buffer.from("market"), b], PROGRAM_ID)[0];
  },
  position: (market: PublicKey, user: PublicKey) =>
    PublicKey.findProgramAddressSync([Buffer.from("position"), market.toBuffer(), user.toBuffer()], PROGRAM_ID)[0],
};

async function ensureConfig(p: Program<ExitValue>) {
  const info = await connection.getAccountInfo(pda.config());
  if (info) return;
  await p.methods.initialize().rpc();
}

// ---------- Exit oracle ----------

export interface OnchainExitPrice {
  address: string;
  priceUsd: number;
  lossBps: number[];
  safeChunkUsd: number;
  liquidityUsd: number;
  score: number;
  grade: string;
  flags: number;
  updatedAt: number;
  slot: number;
}

/** Encode a token report as oracle args: price, slippage curve from live quotes, safe chunk, grade, flags. */
export function exitPriceArgs(t: TokenReport) {
  const lossBps = CURVE_SIZES_USD.map((size) => {
    const step = t.ladder.find((s) => s.sizeUsd === size);
    if (!step || step.outUsd == null || step.loss == null) return NO_ROUTE;
    return Math.min(10_000, Math.max(0, Math.round(step.loss * 10_000)));
  });
  const has = (label: string) => t.checks.some((c) => c.severity !== "ok" && c.label.toLowerCase().includes(label));
  const flags =
    (has("freeze") ? FLAGS.freeze : 0) |
    (has("mint authority") ? FLAGS.mint : 0) |
    (has("permanent delegate") ? FLAGS.permanentDelegate : 0) |
    (has("transfer fee") ? FLAGS.transferFee : 0) |
    (has("honeypot") ? FLAGS.honeypot : 0);
  const safeChunkUsd = Math.max(0, Math.floor((0.02 * (t.depthUsd / 2)) / 0.98));
  return {
    priceE12: new BN(Math.round(t.priceUsd * 1e12).toString()),
    lossBps,
    safeChunkUsd: new BN(safeChunkUsd),
    liquidityUsd: new BN(Math.round(t.reserveUsd)),
    score: t.score,
    grade: t.grade.charCodeAt(0),
    flags,
  };
}

export async function publishExitPrice(t: TokenReport): Promise<string> {
  const kp = authority();
  const p = program(kp);
  await ensureConfig(p);
  const mint = new PublicKey(t.address);
  return p.methods
    .publishExitPrice(mint, exitPriceArgs(t))
    .accountsPartial({ config: pda.config(), exitPrice: pda.exitPrice(mint), authority: kp.publicKey })
    .rpc();
}

export async function readExitPrice(mint: string): Promise<OnchainExitPrice | null> {
  const address = pda.exitPrice(new PublicKey(mint));
  const a = await program().account.exitPrice.fetchNullable(address);
  if (!a) return null;
  return {
    address: address.toBase58(),
    priceUsd: Number(a.priceE12.toString()) / 1e12,
    lossBps: a.lossBps,
    safeChunkUsd: a.safeChunkUsd.toNumber(),
    liquidityUsd: a.liquidityUsd.toNumber(),
    score: a.score,
    grade: String.fromCharCode(a.grade),
    flags: a.flags,
    updatedAt: a.updatedAt.toNumber(),
    slot: a.slot.toNumber(),
  };
}

/** Same interpolation as ExitPrice::exit_price_e12 on-chain: what a position of `sizeUsd` really fetches per token. */
export function exitPriceAt(e: Pick<OnchainExitPrice, "priceUsd" | "lossBps">, sizeUsd: number): number {
  let prev = [0, 0];
  for (let i = 0; i < CURVE_SIZES_USD.length; i++) {
    const s = CURVE_SIZES_USD[i];
    const l = e.lossBps[i];
    if (l === NO_ROUTE) return 0;
    if (sizeUsd <= s) {
      const loss = prev[1] + (Math.max(0, l - prev[1]) * (sizeUsd - prev[0])) / Math.max(1, s - prev[0]);
      return (e.priceUsd * (10_000 - Math.floor(loss))) / 10_000;
    }
    prev = [s, l];
  }
  return (e.priceUsd * (10_000 - prev[1])) / 10_000;
}

// ---------- Drain markets ----------

export interface DrainMarket {
  id: number;
  address: string;
  pool: string;
  tokenMint: string;
  thresholdBps: number;
  startLiquidityUsd: number;
  endLiquidityUsd: number;
  startTs: number;
  endTs: number;
  yesLamports: number;
  noLamports: number;
  outcome: "open" | "drained" | "held";
}

const OUTCOME = ["open", "drained", "held"] as const;

function toMarket(address: PublicKey, a: Awaited<ReturnType<Program<ExitValue>["account"]["market"]["fetch"]>>): DrainMarket {
  return {
    id: a.id.toNumber(),
    address: address.toBase58(),
    pool: a.pool.toBase58(),
    tokenMint: a.tokenMint.toBase58(),
    thresholdBps: a.thresholdBps,
    startLiquidityUsd: a.startLiquidityUsd.toNumber(),
    endLiquidityUsd: a.endLiquidityUsd.toNumber(),
    startTs: a.startTs.toNumber(),
    endTs: a.endTs.toNumber(),
    yesLamports: a.yesTotal.toNumber(),
    noLamports: a.noTotal.toNumber(),
    outcome: OUTCOME[a.outcome] ?? "open",
  };
}

export async function listMarkets(): Promise<DrainMarket[]> {
  const all = await program().account.market.all();
  return all.map((m) => toMarket(m.publicKey, m.account)).sort((a, b) => b.id - a.id);
}

export async function getMarket(id: number): Promise<DrainMarket | null> {
  const address = pda.market(id);
  const a = await program().account.market.fetchNullable(address);
  return a ? toMarket(address, a) : null;
}

export async function createMarket(pool: string, tokenMint: string, thresholdBps: number, startLiquidityUsd: number, durationSecs: number) {
  const kp = authority();
  const p = program(kp);
  await ensureConfig(p);
  const config = await p.account.config.fetch(pda.config());
  const id = config.marketCount.toNumber();
  const signature = await p.methods
    .createMarket(new PublicKey(pool), new PublicKey(tokenMint), thresholdBps, new BN(Math.round(startLiquidityUsd)), new BN(durationSecs))
    .accountsPartial({ config: pda.config(), market: pda.market(id), authority: kp.publicKey })
    .rpc();
  return { id, signature };
}

export async function resolveMarket(id: number, endLiquidityUsd: number) {
  const kp = authority();
  return program(kp)
    .methods.resolve(new BN(Math.round(endLiquidityUsd)))
    .accountsPartial({ config: pda.config(), market: pda.market(id), authority: kp.publicKey })
    .rpc();
}

export interface DrainPosition {
  market: number;
  yesLamports: number;
  noLamports: number;
  claimed: boolean;
}

export async function getPosition(id: number, user: string): Promise<DrainPosition | null> {
  const a = await program().account.position.fetchNullable(pda.position(pda.market(id), new PublicKey(user)));
  return a ? { market: id, yesLamports: a.yes.toNumber(), noLamports: a.no.toNumber(), claimed: a.claimed } : null;
}

async function unsigned(tx: Transaction, feePayer: PublicKey): Promise<string> {
  tx.feePayer = feePayer;
  tx.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
}

/** Unsigned bet transaction for the user's wallet to sign (devnet). */
export async function buildBetTx(id: number, user: string, side: "yes" | "no", lamports: number): Promise<string> {
  const u = new PublicKey(user);
  const market = pda.market(id);
  const ix = await program()
    .methods.bet(side === "yes" ? 1 : 2, new BN(lamports))
    .accountsPartial({ market, position: pda.position(market, u), user: u, systemProgram: SystemProgram.programId })
    .instruction();
  return unsigned(new Transaction().add(ix), u);
}

export async function buildClaimTx(id: number, user: string): Promise<string> {
  const u = new PublicKey(user);
  const market = pda.market(id);
  const ix = await program()
    .methods.claim()
    .accountsPartial({ market, position: pda.position(market, u), user: u })
    .instruction();
  return unsigned(new Transaction().add(ix), u);
}

export async function sendSigned(base64: string): Promise<string> {
  const sig = await connection.sendRawTransaction(Buffer.from(base64, "base64"), { skipPreflight: false });
  await connection.confirmTransaction(sig, "confirmed");
  return sig;
}

export async function devnetBalance(address: string): Promise<number> {
  return connection.getBalance(new PublicKey(address));
}
