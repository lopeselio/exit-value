"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

interface Drain { pool: string; name: string; pulledPct: number; pulledUsd: number; reserveUsd: number }
interface Alert { id: string; title: string; body: string; href: string }

const pct = (x: number) => `−${Math.round(x * 100)}%`;
const money = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${Math.round(n)}`);

function notify(a: Alert) {
  if ("Notification" in window && Notification.permission === "granted") {
    const n = new Notification(a.title, { body: a.body, icon: "/icon.svg", tag: a.id });
    n.onclick = () => window.open(a.href, "_self");
  }
}

/**
 * "Notify me when a pool starts draining": checks the live drain scan while the tab is open. Switching it on sends one
 * notification with what's draining right now; after that, one for each pool that starts draining.
 */
export function DrainAlerts() {
  const [on, setOn] = useState(false);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [denied, setDenied] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!on) return;
    let stop = false;
    const push = (a: Alert) => {
      notify(a);
      setAlerts((l) => [a, ...l].slice(0, 3));
    };
    const tick = async () => {
      const r = await fetch("/api/drains", { cache: "no-store" }).catch(() => null);
      if (!r?.ok || stop) return;
      const { drains } = (await r.json()) as { drains: Drain[] };
      if (seen.current === null) {
        seen.current = new Set(drains.map((d) => d.pool));
        const top = drains[0];
        push(
          top
            ? {
                id: `now:${top.pool}`,
                title: `${drains.length} pool${drains.length === 1 ? "" : "s"} draining right now`,
                body: `Worst: ${top.name}, ${pct(top.pulledPct)} liquidity in 24h. You'll be pinged when another starts.`,
                href: `/replay?pool=${top.pool}`,
              }
            : { id: "now:none", title: "Drain alerts are on", body: "No pool is being drained right now. You'll be pinged when one starts.", href: "/drains" },
        );
        return;
      }
      for (const d of drains) {
        if (seen.current.has(d.pool)) continue;
        seen.current.add(d.pool);
        push({
          id: d.pool,
          title: `${d.name} is being drained`,
          body: `${money(d.pulledUsd)} pulled, ${pct(d.pulledPct)} of its liquidity in 24h. Get out while there's a pool to sell into.`,
          href: `/replay?pool=${d.pool}`,
        });
      }
    };
    tick();
    const t = setInterval(tick, 5 * 60_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [on]);

  async function toggle() {
    if (!on && "Notification" in window && Notification.permission === "default") await Notification.requestPermission();
    setDenied("Notification" in window && Notification.permission === "denied");
    if (on) seen.current = null;
    setOn((v) => !v);
  }

  return (
    <div className="w-full max-w-[22rem]">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={on}
        className={`h-9 w-full rounded-md border border-edge px-3 text-sm font-semibold ${on ? "bg-exit text-on-exit" : "bg-panel hover:bg-panel-2"}`}
      >
        {on ? "● Drain alerts on" : "Notify me when a pool starts draining"}
      </button>
      {denied && <p className="mt-2 text-xs text-muted">Notifications are blocked for this site. Alerts still show here.</p>}
      {on && (
        <ul className="mt-3 space-y-2" aria-live="polite">
          {alerts.map((a) => (
            <li key={a.id}>
              <Link href={a.href} className="flex gap-3 rounded-xl border border-edge bg-panel/95 p-3 shadow-xl backdrop-blur hover:border-exit">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-trapped" />
                <span>
                  <span className="block text-sm font-semibold">{a.title}</span>
                  <span className="mt-0.5 block text-xs text-muted">{a.body}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
