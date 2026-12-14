"use client";

import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { connectWallet, signOrSend, useSolanaWallets } from "@/lib/wallet-client";

export interface MarketView {
  id: number;
  address: string;
  pool: string;
  poolName: string;
  tokenMint: string;
  thresholdBps: number;
  startLiquidityUsd: number;
  endLiquidityUsd: number;
  liveLiquidityUsd: number | null;
  endTs: number;
  yesLamports: number;
  noLamports: number;
  outcome: "open" | "drained" | "held";
  nowSec: number; // server time when the page rendered
}

const money = (n: number) =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(0)}`;
const sol = (lamports: number) => `${(lamports / 1e9).toLocaleString("en-US", { maximumFractionDigits: 3 })} SOL`;
function left(endTs: number, nowSec: number) {
  const s = Math.max(0, endTs - nowSec);
  if (s < 3_600) return `${Math.ceil(s / 60)} min left`;
  return `${Math.floor(s / 3_600)}h ${Math.ceil((s % 3_600) / 60)}m left`;
}

type Status = { kind: "idle" } | { kind: "busy"; text: string } | { kind: "ok"; text: string; tx: string } | { kind: "error"; text: string };

/** One drain market: liquidity vs. the drain line, the YES/NO pools, and bet or claim with a devnet wallet. */
export function MarketCard({ m }: { m: MarketView }) {
  const router = useRouter();
  const wallets = useSolanaWallets({ signing: true });
  const [session, setSession] = useState<{ wallet: Wallet; account: WalletAccount } | null>(null);
  const [amount, setAmount] = useState("0.05");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [picking, setPicking] = useState<null | ((w: Wallet) => void)>(null);

  const floor = (m.startLiquidityUsd * (10_000 - m.thresholdBps)) / 10_000;
  const now = m.outcome === "open" ? m.liveLiquidityUsd : m.endLiquidityUsd;
  const total = m.yesLamports + m.noLamports;
  const yesShare = total > 0 ? m.yesLamports / total : 0.5;
  const closed = m.outcome !== "open" || m.nowSec >= m.endTs;
  const fill = now != null ? Math.min(1, now / Math.max(m.startLiquidityUsd, now)) : 1;
  const line = floor / Math.max(m.startLiquidityUsd, now ?? 0);

  async function withWallet(run: (w: Wallet, a: WalletAccount) => Promise<void>) {
    const go = async (w: Wallet) => {
      setPicking(null);
      try {
        const account = session?.wallet === w ? session.account : await connectWallet(w);
        setSession({ wallet: w, account });
        await run(w, account);
      } catch (e) {
        setStatus({ kind: "error", text: (e as Error).message || "Cancelled." });
      }
    };
    if (session) return go(session.wallet);
    if (wallets.length === 1) return go(wallets[0]);
    if (wallets.length === 0) return setStatus({ kind: "error", text: "No Solana wallet found. Install Phantom, Solflare or Backpack and switch it to devnet." });
    setPicking(() => go);
  }

  async function signAndSend(path: string, body: object, w: Wallet, a: WalletAccount, done: string) {
    setStatus({ kind: "busy", text: "Building transaction…" });
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, user: a.address }) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    setStatus({ kind: "busy", text: `Approve in ${w.name} (devnet)…` });
    const signed = await signOrSend(w, a, json.transaction, "solana:devnet");
    if ("signature" in signed) {
      setStatus({ kind: "ok", text: done, tx: signed.signature });
      return router.refresh();
    }
    const signedTransaction = signed.signed;
    setStatus({ kind: "busy", text: "Sending to Solana devnet…" });
    const sent = await fetch("/api/markets/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ signedTransaction }) });
    const out = await sent.json();
    if (!sent.ok) throw new Error(out.error);
    setStatus({ kind: "ok", text: done, tx: out.tx });
    router.refresh();
  }

  const bet = (side: "yes" | "no") =>
    withWallet((w, a) => signAndSend(`/api/markets/${m.id}/bet`, { side, sol: Number(amount) }, w, a, `Staked ${amount} SOL on ${side === "yes" ? "drain" : "hold"}.`));
  const claim = () => withWallet((w, a) => signAndSend(`/api/markets/${m.id}/claim`, {}, w, a, "Claimed."));

  return (
    <article className="rounded-xl border border-edge bg-panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Market #{m.id}</p>
          <h3 className="text-lg font-black leading-tight">
            Will {m.poolName} lose {m.thresholdBps / 100}% of its liquidity?
          </h3>
        </div>
        {m.outcome === "open" ? (
          <span className="shrink-0 rounded bg-ink px-2 py-0.5 text-sm font-bold text-bg">{closed ? "Settling" : left(m.endTs, m.nowSec)}</span>
        ) : (
          <span className={`shrink-0 rounded px-2 py-0.5 text-sm font-bold ${m.outcome === "drained" ? "bg-alarm text-white" : "bg-exit text-on-exit"}`}>
            {m.outcome === "drained" ? "Drained" : "Held"}
          </span>
        )}
      </div>

      <div className="mt-4">
        <div className="relative h-5 rounded border border-edge bg-bg">
          <div className={`h-full ${now != null && now <= floor ? "bg-alarm" : "bg-exit"}`} style={{ width: `${fill * 100}%` }} />
          <div className="absolute inset-y-[-6px] w-0.5 bg-ink" style={{ left: `${line * 100}%` }} title="Drain line" />
        </div>
        <p className="num mt-1 text-sm text-muted">
          {money(m.startLiquidityUsd)} at open · drain line {money(floor)} · {m.outcome === "open" ? "now" : "at settlement"}{" "}
          <span className="font-bold text-ink">{now != null ? money(now) : "…"}</span>
        </p>
      </div>

      <div className="mt-4 flex h-8 overflow-hidden rounded border border-edge text-sm font-bold">
        <div className="flex items-center bg-alarm px-2 text-white" style={{ width: `${Math.max(15, yesShare * 100)}%` }}>
          Drain {Math.round(yesShare * 100)}%
        </div>
        <div className="flex flex-1 items-center justify-end bg-exit px-2 text-on-exit">Hold {100 - Math.round(yesShare * 100)}%</div>
      </div>
      <p className="num mt-1 text-sm text-muted">
        {sol(m.yesLamports)} on drain · {sol(m.noLamports)} on hold
      </p>

      {!closed && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`amt-${m.id}`}>Stake in SOL</label>
          <input
            id={`amt-${m.id}`}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="num h-10 w-24 rounded-lg border border-edge/80 bg-bg px-2 font-bold outline-none focus:border-exit"
          />
          <span className="text-sm text-muted">SOL</span>
          <button type="button" onClick={() => bet("yes")} disabled={status.kind === "busy"} className="h-10 rounded-lg border border-edge bg-alarm px-3 font-extrabold text-white disabled:opacity-60">
            Bet drain
          </button>
          <button type="button" onClick={() => bet("no")} disabled={status.kind === "busy"} className="h-10 rounded-lg border border-edge bg-exit px-3 font-extrabold text-on-exit disabled:opacity-60">
            Bet hold
          </button>
        </div>
      )}
      {m.outcome !== "open" && (
        <button type="button" onClick={claim} disabled={status.kind === "busy"} className="mt-4 h-10 rounded-lg border border-edge bg-ink px-3 font-extrabold text-bg disabled:opacity-60">
          Claim winnings
        </button>
      )}

      {picking && (
        <div className="mt-3 flex flex-wrap gap-2">
          {wallets.map((w) => (
            <button key={w.name} type="button" onClick={() => picking(w)} className="flex items-center gap-2 rounded-lg border border-edge bg-bg px-3 py-1.5 text-sm font-bold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={w.icon} alt="" width={16} height={16} />
              {w.name}
            </button>
          ))}
        </div>
      )}
      {status.kind === "busy" && <p className="mt-2 text-sm text-muted">{status.text}</p>}
      {status.kind === "error" && <p className="mt-2 text-sm font-bold text-trapped">{status.text}</p>}
      {status.kind === "ok" && (
        <p className="mt-2 text-sm font-bold text-exit-deep">
          {status.text}{" "}
          <a className="underline" href={status.tx} target="_blank" rel="noreferrer">View on explorer</a>
        </p>
      )}
      <p className="mt-3 text-xs text-muted">
        <a className="underline" href={`https://explorer.solana.com/address/${m.address}?cluster=devnet`} target="_blank" rel="noreferrer">Market account</a>
        {" · "}
        <a className="underline" href={`/token/${m.tokenMint}`}>Token exit report</a>
      </p>
    </article>
  );
}
