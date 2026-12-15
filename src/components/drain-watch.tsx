"use client";

import { useEffect, useRef, useState } from "react";

export interface Snap {
  address: string;
  symbol: string;
  reserveUsd: number;
  markUsd: number;
  exitUsd: number;
  tier: string;
}
interface Saved { at: number; positions: Snap[] }
interface Change { symbol: string; address: string; reservePct: number; fromTier: string; toTier: string }

const RANK: Record<string, number> = { liquid: 0, thin: 1, trapped: 2, unpriced: 3 };
const DROP_ALERT = -0.1; // alert when a pool loses 10%+ of its liquidity

function diff(prev: Snap[], next: Snap[]): Change[] {
  const before = new Map(prev.map((p) => [p.address, p]));
  return next
    .flatMap((n) => {
      const p = before.get(n.address);
      if (!p || p.reserveUsd <= 0 || n.markUsd < 1) return [];
      return [{ symbol: n.symbol, address: n.address, reservePct: n.reserveUsd / p.reserveUsd - 1, fromTier: p.tier, toTier: n.tier }];
    })
    .filter((c) => Math.abs(c.reservePct) >= 0.05 || c.fromTier !== c.toTier)
    .sort((a, b) => a.reservePct - b.reservePct);
}

const ago = (ms: number) => {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};

const usdShort = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${Math.round(n)}`);
const pctFmt = (x: number) => `${x > 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;

export function DrainWatch({ wallet, current }: { wallet: string; current: Snap[] }) {
  const key = `ev:snap:${wallet}`;
  const [since, setSince] = useState<{ label: string; changes: Change[] } | null>(null);
  const [live, setLive] = useState(false);
  const [liveChanges, setLiveChanges] = useState<Change[]>([]);
  const [lastPoll, setLastPoll] = useState<number | null>(null);
  const baseline = useRef<Snap[]>(current);
  const notified = useRef<Set<string>>(new Set());

  // Compare with the last visit, then store this visit as the new reference.
  // Deferred to a frame so the effect only touches the external store (localStorage).
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const now = Date.now();
        const raw = localStorage.getItem(key);
        if (raw) {
          const saved = JSON.parse(raw) as Saved;
          if (now - saved.at > 60_000) setSince({ label: ago(now - saved.at), changes: diff(saved.positions, current) });
        }
        localStorage.setItem(key, JSON.stringify({ at: now, positions: current } satisfies Saved));
      } catch {
        /* storage unavailable */
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [key, current]);

  useEffect(() => {
    if (!live) return;
    baseline.current = current;
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/wallet/${wallet}/liquidity`, { cache: "no-store" });
        if (!r.ok) return;
        const data = (await r.json()) as { at: number; positions: Snap[] };
        if (stop) return;
        const ch = diff(baseline.current, data.positions);
        setLiveChanges(ch);
        setLastPoll(data.at);
        for (const c of ch) {
          const worse = c.reservePct <= DROP_ALERT || RANK[c.toTier] > RANK[c.fromTier];
          const id = `${c.address}:${c.toTier}:${Math.floor(c.reservePct * 10)}`;
          if (worse && !notified.current.has(id) && "Notification" in window && Notification.permission === "granted") {
            notified.current.add(id);
            new Notification(`${c.symbol} liquidity ${pctFmt(c.reservePct)}`, {
              body: c.fromTier !== c.toTier ? `Now ${c.toTier} (was ${c.fromTier}). Check your exit.` : "The pool you'd sell into is getting thinner.",
              icon: "/icon.svg",
            });
          }
        }
      } catch {
        /* network blip, try next tick */
      }
    };
    tick();
    const t = setInterval(tick, 60_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [live, wallet, current]);

  async function toggle() {
    if (!live && "Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission();
    }
    // Confirm with what's being watched, so you know alerts work before anything moves.
    if (!live && "Notification" in window && Notification.permission === "granted") {
      const held = current.filter((c) => c.markUsd >= 1 && c.reserveUsd > 0);
      // Your biggest position in the worst tier, ignoring dust.
      const worth = held.filter((c) => c.markUsd >= 50);
      const thinnest = [...(worth.length ? worth : held)].sort((a, b) => RANK[b.tier] - RANK[a.tier] || b.markUsd - a.markUsd)[0];
      new Notification("Drain watch is on", {
        body:
          `Watching the pools behind ${held.length} of your positions.` +
          (thinnest ? ` Thinnest: ${thinnest.symbol}, ${thinnest.tier}, ${usdShort(thinnest.reserveUsd)} in its pools.` : "") +
          " You'll be pinged if one loses 10%+ of its liquidity.",
        icon: "/icon.svg",
      });
    }
    setLive((l) => !l);
  }

  return (
    <div className="rounded-lg border border-line bg-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">Since your last check</h3>
          <p className="mt-1 text-sm text-muted">
            {since ? `Last checked ${since.label} on this device.` : "First visit on this device. Come back later to see how your exit liquidity moved."}
          </p>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={live}
          className={`h-9 rounded-md px-3 text-sm font-semibold ${live ? "border border-edge bg-exit text-on-exit" : "border border-edge bg-panel text-ink hover:bg-panel-2"}`}
        >
          {live ? "● Watching live" : "Watch live + notify me"}
        </button>
      </div>

      {since && <ChangeList changes={since.changes} empty="No pool you hold has moved more than 5%." />}

      {live && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm text-muted">
            Checking while this tab is open{lastPoll ? ` · updated ${new Date(lastPoll).toLocaleTimeString()}` : "…"}. You&apos;ll get
            a notification if a pool loses 10%+ of its liquidity or a position slips a tier.
          </p>
          <ChangeList changes={liveChanges} empty="Nothing has moved since you started watching." />
        </div>
      )}
    </div>
  );
}

function ChangeList({ changes, empty }: { changes: Change[]; empty: string }) {
  if (changes.length === 0) return <p className="mt-3 text-sm text-muted">{empty}</p>;
  return (
    <ul className="mt-3 space-y-1.5">
      {changes.slice(0, 8).map((c) => (
        <li key={c.address} className="flex items-center justify-between gap-3 text-sm">
          <span className="font-medium">{c.symbol}</span>
          <span className="num text-sm text-muted">
            liquidity{" "}
            <span className={c.reservePct < 0 ? "text-trapped" : "text-liquid"}>{pctFmt(c.reservePct)}</span>
            {c.fromTier !== c.toTier && (
              <>
                {" "}· {c.fromTier} → <span className={RANK[c.toTier] > RANK[c.fromTier] ? "text-trapped" : "text-liquid"}>{c.toTier}</span>
              </>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
