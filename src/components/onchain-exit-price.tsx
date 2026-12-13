"use client";

import { useState } from "react";

export interface ExitPriceView {
  address: string;
  priceUsd: number;
  lossBps: number[];
  safeChunkUsd: number;
  liquidityUsd: number;
  score: number;
  grade: string;
  updatedAt: number;
  slot: number;
}

const SIZES = ["$100", "$1K", "$10K", "$50K", "$250K", "$1M"];
const price = (n: number) => (n === 0 ? "no route" : n < 0.01 ? `$${n.toPrecision(3)}` : `$${n.toLocaleString("en-US", { maximumFractionDigits: 4 })}`);

/** The token's exit price as stored on Solana, with a button to publish a fresh one. */
export function OnchainExitPrice({ mint, symbol, initial, pda }: { mint: string; symbol: string; initial: ExitPriceView | null; pda: string }) {
  const [e, setE] = useState(initial);
  const [state, setState] = useState<{ busy?: boolean; error?: string; tx?: string }>({});

  async function publish() {
    setState({ busy: true });
    const res = await fetch(`/api/oracle/${mint}`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) return setState({ error: json.error });
    setE(json.exitPrice);
    setState({ tx: json.tx });
  }

  return (
    <div className="rounded-xl border-2 border-ink bg-panel p-5">
      {e ? (
        <>
          <p className="text-sm text-muted">
            Mark {price(e.priceUsd)} · grade {e.grade} ({e.score}/100) · safe chunk ${e.safeChunkUsd.toLocaleString("en-US")} · updated{" "}
            {new Date(e.updatedAt * 1000).toUTCString().slice(5, 22)} UTC, slot {e.slot.toLocaleString("en-US")}
          </p>
          <table className="num mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-1 font-semibold">Selling</th>
                {SIZES.map((s) => (
                  <th key={s} className="py-1 text-right font-semibold">{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-line">
                <td className="py-1.5 font-bold">Exit price</td>
                {e.lossBps.map((l, i) => (
                  <td key={SIZES[i]} className={`py-1.5 text-right font-bold ${l === 65535 ? "text-trapped" : l > 1000 ? "text-trapped" : l > 200 ? "text-thin" : ""}`}>
                    {l === 65535 ? "no route" : price((e.priceUsd * (10_000 - l)) / 10_000)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-1 text-muted">Below mark</td>
                {e.lossBps.map((l, i) => (
                  <td key={SIZES[i]} className="py-1 text-right text-muted">{l === 65535 ? "–" : `${(l / 100).toFixed(1)}%`}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </>
      ) : (
        <p className="text-muted">No exit price for {symbol} on-chain yet.</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={publish} disabled={state.busy} className="h-10 rounded-lg border-2 border-ink bg-ink px-4 font-extrabold text-white disabled:opacity-60">
          {state.busy ? "Publishing…" : e ? "Refresh on-chain" : "Publish to Solana"}
        </button>
        <a className="text-sm font-bold underline" href={`https://explorer.solana.com/address/${pda}?cluster=devnet`} target="_blank" rel="noreferrer">
          Oracle account
        </a>
        {state.tx && (
          <a className="text-sm font-bold text-exit-deep underline" href={state.tx} target="_blank" rel="noreferrer">Published, view transaction</a>
        )}
        {state.error && <span className="text-sm font-bold text-trapped">{state.error}</span>}
      </div>
    </div>
  );
}
