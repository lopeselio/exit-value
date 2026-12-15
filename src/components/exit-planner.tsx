"use client";

import { useState } from "react";
import { RunExitPlan } from "./run-exit-plan";

const PARTICIPATION = 0.2;
const fmt = (n: number) =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

/**
 * Loss for selling `size` at once, from live quotes when they cover it: exact match, or interpolated
 * between the two nearest quoted sizes. Past a size with no route, there's no route. Otherwise the pool model.
 */
function lossFromQuotes(size: number, quotes: { sizeUsd: number; loss: number }[], model: number): { loss: number; live: boolean } {
  if (size <= 0 || quotes.length === 0) return { loss: model, live: false };
  const q = [...quotes].sort((a, b) => a.sizeUsd - b.sizeUsd);
  const exact = q.find((x) => Math.abs(x.sizeUsd - size) / size < 0.01);
  if (exact) return { loss: exact.loss, live: true };
  const hi = q.findIndex((x) => x.sizeUsd > size);
  if (hi === -1) {
    const last = q[q.length - 1];
    return last.loss >= 1 ? { loss: 1, live: true } : { loss: Math.max(model, last.loss), live: false };
  }
  if (hi === 0) return { loss: Math.min(model, q[0].loss), live: false };
  const a = q[hi - 1], b = q[hi];
  if (b.loss >= 1) return a.loss >= 1 ? { loss: 1, live: true } : { loss: Math.max(model, a.loss), live: false };
  const k = Math.log(size / a.sizeUsd) / Math.log(b.sizeUsd / a.sizeUsd);
  return { loss: a.loss + (b.loss - a.loss) * k, live: true };
}

/** How to sell a position without leaning on the pool: chunk size, daily pace, days to exit. */
export function ExitPlanner({
  mint,
  symbol,
  depthUsd,
  buyUsd24h,
  token2022,
  initialUsd = 10_000,
  quotes = [],
}: {
  mint: string;
  symbol: string;
  depthUsd: number;
  buyUsd24h: number;
  token2022: boolean;
  initialUsd?: number;
  /** Live Jupiter quotes: sale size at the displayed price, and the share lost (1 = no route). */
  quotes?: { sizeUsd: number; loss: number }[];
}) {
  const [raw, setRaw] = useState(String(initialUsd));
  const size = Math.max(0, Number(raw.replace(/[^0-9.]/g, "")) || 0);

  // Same math as lib/exit: chunks under 2% impact, at most 20% of daily buy volume per day.
  const chunk = Math.max(1, (0.02 * (depthUsd / 2)) / 0.98);
  const perDay = buyUsd24h * PARTICIPATION;
  const chunks = size > 0 ? Math.ceil(size / chunk) : 0;
  const days = perDay > 0 ? size / perDay : Infinity;
  const modelLoss = size > 0 && depthUsd > 0 ? 1 - (depthUsd / 2) / (depthUsd / 2 + size) : 0;
  const { loss: oneShotLoss, live } = lossFromQuotes(size, quotes, modelLoss);

  return (
    <div className="rounded-xl border border-edge bg-panel p-5">
      <label htmlFor="plan-size" className="font-bold">
        I want to sell
      </label>
      <div className="mt-2 flex items-center gap-2">
        <span className="text-2xl font-black">$</span>
        <input
          id="plan-size"
          inputMode="decimal"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          className="num h-12 w-44 rounded-lg border border-edge/80 bg-bg px-3 text-xl font-extrabold outline-none focus:border-exit"
        />
        <span className="text-muted">of {symbol}</span>
      </div>

      {size > 0 && (
        <dl className="mt-5 grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted">All at once</dt>
            <dd className={`num text-2xl font-black ${oneShotLoss > 0.1 ? "text-trapped" : oneShotLoss > 0.02 ? "text-thin" : "text-liquid"}`}>
              −{(oneShotLoss * 100).toFixed(1)}%
            </dd>
            <dd className="text-sm text-muted">
              {oneShotLoss >= 1 ? "no route for a sale this size" : `${live ? "live Jupiter quote" : "price impact"}, about ${fmt(size * oneShotLoss)} lost`}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Clean chunks</dt>
            <dd className="num text-2xl font-black">
              {chunks} × {fmt(Math.min(chunk, size))}
            </dd>
            <dd className="text-sm text-muted">each under 2% impact</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Without leaning on the pool</dt>
            <dd className="num text-2xl font-black">
              {days === Infinity ? "no buyers" : days < 1 ? "under a day" : `${Math.ceil(days)} day${Math.ceil(days) > 1 ? "s" : ""}`}
            </dd>
            <dd className="text-sm text-muted">at {fmt(perDay)}/day, 20% of daily buy volume</dd>
          </div>
        </dl>
      )}
      <p className="mt-4 text-sm text-muted">
        Selling in chunks only helps if buyers keep arriving between them. The pace above keeps your sells to a fifth of
        what buyers bring in each day, a common rule of thumb for large orders.
      </p>
      <RunExitPlan key={Math.round(size)} mint={mint} symbol={symbol} usd={size} token2022={token2022} />
    </div>
  );
}
