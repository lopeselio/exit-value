"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

interface Sell {
  mint: string;
  symbol: string;
  rank: number;
  holder: string;
  holderPct: number;
  soldUsd: number;
  sells: number;
  lastAt: string;
  yourUsd: number;
}

const money = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${Math.round(n)}`);
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const when = (iso: string) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`;
};
const id = (s: Sell) => `${s.mint}:${s.holder}:${s.lastAt}`;

/** Top holders of your tokens who are selling, with browser notifications for new sells while the tab is open. */
export function HolderAlerts({ wallet }: { wallet: string }) {
  const [sells, setSells] = useState<Sell[] | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [live, setLive] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/wallet/${wallet}/holders`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return setSells((s) => s ?? []);
    const { sells: next, checked: ck } = (await r.json()) as { sells: Sell[]; checked: string[] };
    setChecked(ck ?? []);
    if (seen.current && "Notification" in window && Notification.permission === "granted") {
      for (const s of next) {
        if (seen.current.has(id(s))) continue;
        new Notification(`${s.symbol}: holder #${s.rank} is selling`, {
          body: `${short(s.holder)} sold ${money(s.soldUsd)} and still holds ${(s.holderPct * 100).toFixed(1)}% of supply. They're ahead of you in the exit queue.`,
          icon: "/icon.svg",
        });
      }
    }
    seen.current = new Set(next.map(id));
    setSells(next);
  }, [wallet]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    if (!live) return () => clearTimeout(first);
    const t = setInterval(load, 120_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [live, load]);

  async function toggle() {
    if (!live && "Notification" in window && Notification.permission === "default") await Notification.requestPermission();
    // Confirm with the latest sell, so you see what an alert looks like before the next one.
    if (!live && "Notification" in window && Notification.permission === "granted") {
      const s = sells?.[0];
      new Notification(s ? `${s.symbol}: holder #${s.rank} sold ${money(s.soldUsd)} ${when(s.lastAt)}` : "Holder alerts are on", {
        body: s
          ? `${short(s.holder)} still holds ${(s.holderPct * 100).toFixed(1)}% of supply, ahead of you in the exit queue. You'll be pinged when another top holder sells.`
          : "None of the top 40 holders of your tokens sold in the last 24 hours. You'll be pinged when one does.",
        icon: "/icon.svg",
      });
    }
    setLive((l) => !l);
  }

  return (
    <div className="rounded-lg border border-edge bg-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="sub-title">Top holders selling</h3>
          <p className="mt-1 text-sm text-muted">The 40 biggest holders of your tokens who sold in the main pool in the last 24 hours. They&apos;re ahead of you in the exit queue.</p>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={live}
          className={`h-9 rounded-md border border-edge px-3 text-sm font-semibold ${live ? "bg-exit text-on-exit" : "bg-panel hover:bg-panel-2"}`}
        >
          {live ? "● Alerting" : "Alert me when one sells"}
        </button>
      </div>
      {sells === null ? (
        <p className="mt-3 text-sm text-muted">Checking who&apos;s selling…</p>
      ) : sells.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          None of the top 40 holders sold in the last 24 hours{checked.length ? ` (checked ${checked.join(", ")})` : ""}.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {sells.slice(0, 8).map((s) => (
            <li key={id(s)} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
              <span>
                <Link href={`/token/${s.mint}`} className="font-bold hover:text-exit-deep">{s.symbol}</Link>{" "}
                <span className="text-muted">holder #{s.rank}</span>{" "}
                <a href={`https://solscan.io/account/${s.holder}`} target="_blank" rel="noreferrer" className="num text-muted underline">{short(s.holder)}</a>
              </span>
              <span className="num">
                <span className="font-bold text-trapped">sold {money(s.soldUsd)}</span>
                <span className="text-muted"> · still holds {(s.holderPct * 100).toFixed(1)}% · {when(s.lastAt)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {live && <p className="mt-3 text-xs text-muted">Checking every 2 minutes while this tab is open.</p>}
    </div>
  );
}
