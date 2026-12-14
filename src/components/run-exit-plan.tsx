"use client";

import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { useEffect, useState } from "react";
import { connectWallet, signOrSend, useSolanaWallets } from "@/lib/wallet-client";

interface Built {
  requestId: string;
  transaction: string;
  symbol: string;
  capped: boolean;
  plan: { totalUsd: number; orders: number; orderUsd: number; intervalSec: number };
}
type Step =
  | { s: "idle" }
  | { s: "pick" }
  | { s: "building" }
  | { s: "review"; built: Built }
  | { s: "signing"; built: Built }
  | { s: "done"; built: Built; signature: string; order?: string }
  | { s: "error"; message: string };

const fmt = (n: number) =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
function every(sec: number) {
  if (sec % 86_400 === 0) return sec === 86_400 ? "every day" : `every ${sec / 86_400} days`;
  if (sec >= 3_600) return `every ${+(sec / 3_600).toFixed(1)} hours`;
  return `every ${Math.round(sec / 60)} minutes`;
}

interface Stock {
  symbol: string;
  name: string;
  mint: string;
  liquidityUsd: number;
  cleanChunkUsd: number;
}

/**
 * Runs the exit plan from the user's own wallet: into USDC as a Jupiter recurring order, or one chunk at a time
 * through a Jupiter swap, into USDC or into a tokenized stock.
 */
export function RunExitPlan({ mint, symbol, usd, token2022 }: { mint: string; symbol: string; usd: number; token2022: boolean }) {
  const [stocks, setStocks] = useState<Stock[] | null>(null);
  const [into, setInto] = useState<string>("");

  useEffect(() => {
    let live = true;
    fetch("/api/stocks")
      .then((r) => (r.ok ? r.json() : []))
      .then((s: Stock[]) => live && setStocks(s))
      .catch(() => live && setStocks([]));
    return () => {
      live = false;
    };
  }, []);

  const stock = stocks?.find((s) => s.mint === into);
  return (
    <div className="mt-4 border-t border-line pt-4">
      <label className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-bold">Exit into</span>
        <select
          value={into}
          onChange={(e) => setInto(e.target.value)}
          className="h-10 rounded-lg border border-edge bg-bg px-3 font-semibold"
        >
          <option value="">USDC</option>
          {stocks && stocks.length > 0 && (
            <optgroup label="Tokenized stocks">
              {stocks.map((s) => (
                <option key={s.mint} value={s.mint}>
                  {s.symbol}: {s.name.replace(/ xStock$/i, "")}
                  {s.cleanChunkUsd < usd ? " (hard to sell back)" : ""}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {stocks === null && <span className="text-muted">Loading stocks…</span>}
      </label>
      {stock && (
        <p className={`mt-2 text-sm ${stock.cleanChunkUsd < usd ? "font-semibold text-thin" : "text-muted"}`}>
          {stock.symbol} has {fmt(stock.liquidityUsd)} of liquidity on Solana and sells back cleanly up to {fmt(stock.cleanChunkUsd)}.
          {stock.cleanChunkUsd < usd ? " Swapping a big position in here trades one trap for another." : ""}{" "}
          <a
            className="font-bold text-exit-deep underline"
            target="_blank"
            rel="noreferrer"
            href={`https://dial.to/?action=solana-action:${encodeURIComponent(`https://exit-value-seven.vercel.app/api/actions/exit/${mint}?into=${stock.mint}`)}`}
          >
            Share as a Blink
          </a>
        </p>
      )}
      {token2022 || stock ? (
        <SellChunk key={into} mint={mint} symbol={symbol} usd={usd} into={stock} />
      ) : (
        <RecurringPlan mint={mint} usd={usd} />
      )}
    </div>
  );
}

/** Turns the exit plan into a Jupiter recurring sell order into USDC that the user signs in their own wallet. */
function RecurringPlan({ mint, usd }: { mint: string; usd: number }) {
  const wallets = useSolanaWallets({ signing: true });
  const [step, setStep] = useState<Step>({ s: "idle" });
  const [session, setSession] = useState<{ wallet: Wallet; account: WalletAccount } | null>(null);

  async function build(w: Wallet) {
    setStep({ s: "building" });
    try {
      const account = session?.wallet === w ? session.account : await connectWallet(w);
      setSession({ wallet: w, account });
      const res = await fetch("/api/exit-order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user: account.address, mint, usd }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Couldn't build the order.");
      setStep({ s: "review", built: json as Built });
    } catch (e) {
      setStep({ s: "error", message: (e as Error).message || "Wallet connection was cancelled." });
    }
  }

  async function sign(built: Built) {
    if (!session) return;
    setStep({ s: "signing", built });
    try {
      const out = await signOrSend(session.wallet, session.account, built.transaction);
      // A phone wallet that only signs-and-sends has already submitted the order transaction itself.
      if ("signature" in out) return setStep({ s: "done", built, signature: out.signature });
      const signedTransaction = out.signed;
      const res = await fetch("/api/exit-order/execute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: built.requestId, signedTransaction }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Jupiter didn't accept the order.");
      setStep({ s: "done", built, signature: json.signature, order: json.order });
    } catch (e) {
      setStep({ s: "error", message: (e as Error).message || "Signing was cancelled." });
    }
  }

  const button = "h-11 rounded-lg border border-edge bg-exit px-4 font-extrabold text-on-exit hover:bg-exit-deep disabled:opacity-60";

  return (
    <div className="mt-4">
      {step.s === "idle" && (
        <button type="button" className={button} disabled={usd < 100} onClick={() => (wallets.length === 1 ? build(wallets[0]) : setStep({ s: "pick" }))}>
          Run this plan from my wallet
        </button>
      )}
      {step.s === "idle" && (
        <p className="mt-2 text-sm text-muted">
          {usd < 100
            ? "Plans of $100 or more can run as a Jupiter recurring order."
            : "Sets up a Jupiter recurring order that sells in these chunks at this pace. You sign it in your wallet; you can cancel any time on jup.ag."}
        </p>
      )}

      {step.s === "pick" && (
        <div>
          <p className="font-bold">Sign with</p>
          {wallets.length === 0 ? (
            <p className="mt-1 text-sm text-muted">No Solana wallet that can sign was found in this browser. Install Phantom, Solflare or Backpack.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {wallets.map((w) => (
                <button key={w.name} type="button" onClick={() => build(w)} className="flex items-center gap-2 rounded-lg border border-edge bg-bg px-3 py-2 text-sm font-bold hover:bg-panel-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.icon} alt="" width={18} height={18} className="rounded" />
                  {w.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {step.s === "building" && <p className="text-sm text-muted">Sizing the order to what the pools can absorb…</p>}

      {(step.s === "review" || step.s === "signing") && (
        <div>
          <p className="font-bold">
            Sell {fmt(step.built.plan.totalUsd)} of {step.built.symbol} in {step.built.plan.orders} orders of{" "}
            {fmt(step.built.plan.orderUsd)}, {every(step.built.plan.intervalSec)}, into USDC.
          </p>
          <p className="mt-1 text-sm text-muted">
            {step.built.capped ? "Capped at what this wallet holds. " : ""}
            Your tokens go into Jupiter&apos;s recurring-order vault and sell on schedule. Jupiter charges 0.1% per order. Prices
            can move between orders.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className={button} disabled={step.s === "signing"} onClick={() => sign(step.built)}>
              {step.s === "signing" ? `Waiting for ${session?.wallet.name}…` : `Sign in ${session?.wallet.name}`}
            </button>
            <button type="button" className="h-11 rounded-lg border border-edge px-4 font-bold" onClick={() => setStep({ s: "idle" })}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {step.s === "done" && (
        <div className="rounded-lg border border-edge bg-exit/10 p-3">
          <p className="font-bold text-exit-deep">Exit order is live.</p>
          <p className="mt-1 text-sm">
            <a className="underline" href={`https://solscan.io/tx/${step.signature}`} target="_blank" rel="noreferrer">View transaction</a>
            {" · "}
            <a className="underline" href="https://jup.ag/recurring" target="_blank" rel="noreferrer">Manage or cancel on Jupiter</a>
          </p>
        </div>
      )}

      {step.s === "error" && (
        <div>
          <p className="text-sm font-bold text-trapped">{step.message}</p>
          <button type="button" className="mt-2 text-sm font-bold underline" onClick={() => setStep({ s: "idle" })}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

interface Chunk {
  transaction: string;
  symbol: string;
  sellUsd: number;
  outUsd: number;
  lossPct: number;
  into?: { symbol: string; units: number; sellBackLossPct: number; cleanChunkUsd: number };
}
type ChunkStep =
  | { s: "idle" }
  | { s: "pick" }
  | { s: "building" }
  | { s: "review" | "signing"; built: Chunk }
  | { s: "done"; built: Chunk; signature: string }
  | { s: "error"; message: string };

interface Preview {
  ok: boolean;
  error?: string;
  feeSol: number;
  changes: { mint: string; before: number; after: number }[];
}
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const units = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 4 });

/**
 * Token-2022 tokens can't use Jupiter recurring orders, so the plan runs one chunk at a time:
 * a Jupiter swap for the largest sale under 2% impact, signed in the user's own wallet.
 */
function SellChunk({ mint, symbol, usd, into }: { mint: string; symbol: string; usd: number; into?: Stock }) {
  const wallets = useSolanaWallets({ signing: true });
  const [step, setStep] = useState<ChunkStep>({ s: "idle" });
  const [session, setSession] = useState<{ wallet: Wallet; account: WalletAccount } | null>(null);
  const [preview, setPreview] = useState<Preview | "loading" | { failed: string } | null>(null);
  const button = "h-11 rounded-lg border border-edge bg-exit px-4 font-extrabold text-on-exit hover:bg-exit-deep disabled:opacity-60";

  async function build(w: Wallet) {
    setStep({ s: "building" });
    setPreview(null);
    try {
      const account = session?.wallet === w ? session.account : await connectWallet(w);
      setSession({ wallet: w, account });
      const res = await fetch("/api/exit-order/chunk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user: account.address, mint, usd, into: into?.mint }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Couldn't build the sale.");
      setStep({ s: "review", built: json as Chunk });
    } catch (e) {
      setStep({ s: "error", message: (e as Error).message || "Wallet connection was cancelled." });
    }
  }

  /** Simulate the unsigned swap against mainnet right now: nothing is signed or sent. */
  async function simulate(built: Chunk) {
    if (!session) return;
    setPreview("loading");
    try {
      const res = await fetch("/api/exit-order/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ transaction: built.transaction, user: session.account.address }),
      });
      const json = await res.json();
      setPreview(res.ok ? (json as Preview) : { failed: json.error ?? "Couldn't run the preview." });
    } catch (e) {
      setPreview({ failed: (e as Error).message });
    }
  }
  const nameOf = (m: string) => (m === mint ? symbol : m === into?.mint ? into.symbol : m === USDC_MINT ? "USDC" : `${m.slice(0, 4)}…`);

  async function sign(built: Chunk) {
    if (!session) return;
    setStep({ s: "signing", built });
    try {
      const out = await signOrSend(session.wallet, session.account, built.transaction);
      if ("signature" in out) return setStep({ s: "done", built, signature: out.signature });
      const signedTransaction = out.signed;
      const res = await fetch("/api/exit-order/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ signedTransaction }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Solana didn't accept the sale.");
      setStep({ s: "done", built, signature: json.signature });
    } catch (e) {
      setStep({ s: "error", message: (e as Error).message || "Signing was cancelled." });
    }
  }

  return (
    <div className="mt-4">
      {step.s === "idle" && (
        <>
          <button type="button" className={button} onClick={() => (wallets.length === 1 ? build(wallets[0]) : setStep({ s: "pick" }))}>
            {into ? `Swap the first chunk into ${into.symbol}` : "Sell the first chunk now"}
          </button>
          <p className="mt-2 text-sm text-muted">
            {into
              ? `One Jupiter swap from ${symbol} straight into ${into.symbol}, sized to the largest sale under 2% impact and signed in your wallet. Come back at the pace above for the next one.`
              : `${symbol} uses a newer token standard that Jupiter recurring orders don't support yet, so the plan runs one chunk at a time: a Jupiter swap for the largest sale under 2% impact, signed in your wallet. Come back at the pace above for the next one.`}
          </p>
        </>
      )}

      {step.s === "pick" && (
        <div>
          <p className="font-bold">Sign with</p>
          {wallets.length === 0 ? (
            <p className="mt-1 text-sm text-muted">No Solana wallet that can sign was found in this browser. Install Phantom, Solflare or Backpack.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {wallets.map((w) => (
                <button key={w.name} type="button" onClick={() => build(w)} className="flex items-center gap-2 rounded-lg border border-edge bg-bg px-3 py-2 text-sm font-bold hover:bg-panel-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.icon} alt="" width={18} height={18} className="rounded" />
                  {w.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {step.s === "building" && <p className="text-sm text-muted">Getting a live Jupiter quote for one safe chunk…</p>}

      {(step.s === "review" || step.s === "signing") && (
        <div>
          <p className="font-bold">
            {step.built.into
              ? `Swap ${fmt(step.built.sellUsd)} of ${step.built.symbol} for ${step.built.into.units.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${step.built.into.symbol}, worth about ${fmt(step.built.outUsd)}`
              : `Sell ${fmt(step.built.sellUsd)} of ${step.built.symbol} for about ${fmt(step.built.outUsd)} USDC`}{" "}
            ({(step.built.lossPct * 100).toFixed(1)}% below market).
          </p>
          {step.built.into && (
            <p className="mt-1 text-sm">
              <span className="font-semibold">The way back:</span> selling that {step.built.into.symbol} on Solana later would lose about{" "}
              <span className={step.built.into.sellBackLossPct > 0.05 ? "font-bold text-trapped" : "font-bold text-liquid"}>
                {(step.built.into.sellBackLossPct * 100).toFixed(1)}%
              </span>{" "}
              at today&apos;s liquidity.
            </p>
          )}
          <p className="mt-1 text-sm text-muted">One swap through Jupiter. The quote holds for about a minute; slippage is capped at 3%.</p>
          {preview && (
            <div className="mt-3 rounded-lg border border-edge bg-panel-2 p-3 text-sm" aria-live="polite">
              {preview === "loading" ? (
                <p className="text-muted">Simulating this swap on Solana mainnet…</p>
              ) : "failed" in preview ? (
                <p className="font-semibold text-trapped">{preview.failed}</p>
              ) : (
                <>
                  <p className={preview.ok ? "font-semibold text-liquid" : "font-semibold text-trapped"}>
                    {preview.ok ? "Simulated on mainnet: this swap would go through." : `Simulated on mainnet: it would fail. ${preview.error ?? ""}`}
                  </p>
                  {preview.ok && (
                    <ul className="num mt-1.5 space-y-0.5">
                      {preview.changes.map((c) => {
                        const d = c.after - c.before;
                        return (
                          <li key={c.mint} className={d < 0 ? "text-ink" : "text-liquid"}>
                            {d < 0 ? "−" : "+"}{units(Math.abs(d))} {nameOf(c.mint)}
                          </li>
                        );
                      })}
                      <li className="text-muted">Network fee {preview.feeSol.toFixed(6)} SOL</li>
                    </ul>
                  )}
                  <p className="mt-1.5 text-xs text-muted">Run against live mainnet state just now. Nothing was signed or sent.</p>
                </>
              )}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={button} disabled={step.s === "signing"} onClick={() => sign(step.built)}>
              {step.s === "signing" ? `Waiting for ${session?.wallet.name}…` : `Sign in ${session?.wallet.name}`}
            </button>
            <button type="button" className="h-11 rounded-lg border border-edge px-4 font-bold hover:bg-panel-2 disabled:opacity-60" disabled={preview === "loading"} onClick={() => simulate(step.built)}>
              Preview on mainnet
            </button>
            <button type="button" className="h-11 rounded-lg border border-edge px-4 font-bold" onClick={() => { setStep({ s: "idle" }); setPreview(null); }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {step.s === "done" && (
        <div className="rounded-lg border border-edge bg-exit/10 p-3">
          <p className="font-bold text-exit-deep">{step.built.into ? `Swapped into ${step.built.into.symbol}.` : "Chunk sold."} Next one at the pace above.</p>
          <p className="mt-1 text-sm">
            <a className="underline" href={`https://solscan.io/tx/${step.signature}`} target="_blank" rel="noreferrer">View transaction</a>
          </p>
        </div>
      )}

      {step.s === "error" && (
        <div>
          <p className="text-sm font-bold text-trapped">{step.message}</p>
          <button type="button" className="mt-2 text-sm font-bold underline" onClick={() => setStep({ s: "idle" })}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
