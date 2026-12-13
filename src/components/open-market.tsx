"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const THRESHOLDS = [
  [1_000, "10%"],
  [2_500, "25%"],
  [5_000, "50%"],
] as const;
const DURATIONS = [
  [3_600, "1 hour"],
  [21_600, "6 hours"],
  [86_400, "24 hours"],
] as const;

/** Open a drain market on a pool. The server attests the pool's current CoinGecko liquidity on-chain. */
export function OpenMarket({ pool }: { pool: string }) {
  const router = useRouter();
  const [threshold, setThreshold] = useState(2_500);
  const [duration, setDuration] = useState(86_400);
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});

  async function open() {
    setState({ busy: true });
    const res = await fetch("/api/markets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pool, thresholdBps: threshold, durationSecs: duration }),
    });
    const json = await res.json();
    if (!res.ok) return setState({ error: json.error });
    setState({});
    router.push(`/markets#market-${json.id}`);
    router.refresh();
  }

  const select = "h-9 rounded-lg border-2 border-ink/80 bg-bg px-2 text-sm font-bold";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`t-${pool}`}>Drain threshold</label>
      <select id={`t-${pool}`} className={select} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))}>
        {THRESHOLDS.map(([v, l]) => (
          <option key={v} value={v}>loses {l}</option>
        ))}
      </select>
      <label className="sr-only" htmlFor={`d-${pool}`}>Duration</label>
      <select id={`d-${pool}`} className={select} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
        {DURATIONS.map(([v, l]) => (
          <option key={v} value={v}>within {l}</option>
        ))}
      </select>
      <button type="button" onClick={open} disabled={state.busy} className="h-9 rounded-lg border-2 border-ink bg-ink px-3 text-sm font-extrabold text-white disabled:opacity-60">
        {state.busy ? "Opening on-chain…" : "Open market"}
      </button>
      {state.error && <span className="text-sm font-bold text-trapped">{state.error}</span>}
    </div>
  );
}
