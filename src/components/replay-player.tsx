"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export interface ReplayView {
  name: string;
  events: { t: number; kind: "add" | "remove"; usd: number; tx: string; liquidityBefore: number; liquidityAfter: number }[];
  candles: { t: number; close: number; volume: number }[];
  createdAt: number;
  firedAt: number | null;
  firedPct: number | null;
  emptiedAt: number | null;
}

const W = 960, H = 360, PAD = { l: 64, r: 16, t: 18, b: 30 }, SPLIT = 0.58;
const hhmm = (t: number) => new Date(t * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const money = (n: number) =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : n >= 1 ? `$${n.toFixed(0)}` : `$${n.toPrecision(3)}`;

/** Steps through a drained pool's history and shows what Drain watch would have said at each moment. */
export function ReplayPlayer({ r }: { r: ReplayView }) {
  const t0 = Math.min(r.createdAt, r.candles[0]?.t ?? r.createdAt, r.events[0]?.t ?? Infinity);
  const t1 = Math.max(r.emptiedAt ?? 0, r.candles.at(-1)?.t ?? 0, r.events.at(-1)?.t ?? 0) + 900;
  const [now, setNow] = useState(t1);
  const [playing, setPlaying] = useState(false);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    const span = t1 - t0, secs = 14; // the whole history in ~14 seconds
    let last = performance.now();
    const step = (ts: number) => {
      const dt = (ts - last) / 1000;
      last = ts;
      setNow((n) => {
        const next = n + (span / secs) * dt;
        if (next >= t1) {
          setPlaying(false);
          return t1;
        }
        return next;
      });
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [playing, t0, t1]);

  const x = (t: number) => PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const priceTop = PAD.t, priceBot = PAD.t + (H - PAD.t - PAD.b) * SPLIT - 10;
  const liqTop = priceBot + 22, liqBot = H - PAD.b;

  const pMax = Math.max(...r.candles.map((c) => c.close), 1e-12);
  const py = (p: number) => priceBot - (p / pMax) * (priceBot - priceTop);
  const lMax = Math.max(...r.events.map((e) => e.liquidityBefore), 1);
  const ly = (l: number) => liqBot - (l / lMax) * (liqBot - liqTop);

  const liquidityAt = (t: number) => {
    const before = r.events.filter((e) => e.t <= t);
    return before.length ? before.at(-1)!.liquidityAfter : (r.events[0]?.liquidityBefore ?? 0);
  };

  const pricePath = useMemo(
    () => r.candles.map((c, i) => `${i ? "L" : "M"}${x(c.t).toFixed(1)},${py(c.close).toFixed(1)}`).join(""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [r.candles],
  );
  const liqPath = useMemo(() => {
    let d = `M${x(t0)},${ly(r.events[0]?.liquidityBefore ?? 0)}`;
    for (const e of r.events) d += `H${x(e.t)}V${ly(e.liquidityAfter)}`;
    return d + `H${x(t1)}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.events]);

  const status =
    r.emptiedAt != null && now >= r.emptiedAt ? "empty" : r.firedAt != null && now >= r.firedAt ? "draining" : "steady";
  const price = [...r.candles].reverse().find((c) => c.t <= now)?.close ?? null;
  const pulledSoFar = r.events.filter((e) => e.t <= now && e.kind === "remove").reduce((s, e) => s + e.usd, 0);
  const badge = {
    steady: ["steady", "bg-exit/15 text-exit-deep", "No warning signs yet. Liquidity is in place."],
    draining: ["draining", "bg-caution/40 text-ink", `Net liquidity pulled in 24h: ${Math.round((r.firedPct ?? 0) * 100)}% of the pool. Drain watch flags it and notifies holders.`],
    empty: ["empty", "bg-trapped/15 text-trapped", "The rest of the liquidity is gone. There's nothing left to sell into."],
  }[status];

  return (
    <div className="rounded-xl border-2 border-ink bg-panel p-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (now >= t1) setNow(t0);
            setPlaying((p) => !p);
          }}
          className="h-10 rounded-lg border-2 border-ink bg-ink px-4 text-sm font-extrabold text-white"
        >
          {playing ? "Pause" : now >= t1 ? "Replay" : "Play"}
        </button>
        <input
          type="range"
          aria-label="Replay time"
          min={t0}
          max={t1}
          value={now}
          onChange={(e) => {
            setPlaying(false);
            setNow(Number(e.target.value));
          }}
          className="min-w-48 flex-1 accent-[var(--exit-deep)]"
        />
        <span className="num w-24 text-right font-bold">{hhmm(now)} UTC</span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[auto_1fr] sm:items-center">
        <span className={`inline-block rounded-md px-3 py-1.5 text-sm font-extrabold ${badge[1]}`}>Drain watch: {badge[0]}</span>
        <p className="text-sm">{badge[2]}</p>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-muted">Price</dt>
          <dd className="num font-extrabold">{price != null ? money(price) : "—"}</dd>
        </div>
        <div>
          <dt className="text-muted">Liquidity (est.)</dt>
          <dd className="num font-extrabold">{money(liquidityAt(now))}</dd>
        </div>
        <div>
          <dt className="text-muted">Pulled so far</dt>
          <dd className="num font-extrabold text-trapped">{money(pulledSoFar)}</dd>
        </div>
      </dl>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full" role="img" aria-label={`${r.name}: price and liquidity over time`}>
        <text x={PAD.l} y={priceTop - 4} className="fill-[var(--muted)] text-[12px]">Price (USD)</text>
        <text x={PAD.l} y={liqTop - 6} className="fill-[var(--muted)] text-[12px]">Liquidity (USD, est.)</text>
        {r.firedAt != null && (
          <rect x={x(r.firedAt)} y={PAD.t} width={Math.max(0, x(r.emptiedAt ?? t1) - x(r.firedAt))} height={liqBot - PAD.t} className="fill-[var(--caution)]" opacity={0.18} />
        )}
        <path d={pricePath} fill="none" stroke="var(--ink)" strokeWidth={2} />
        <path d={liqPath} fill="none" stroke="var(--exit-deep)" strokeWidth={2.5} />
        {r.events.filter((e) => e.kind === "remove").map((e) => (
          <g key={e.tx}>
            <line x1={x(e.t)} x2={x(e.t)} y1={PAD.t} y2={liqBot} stroke="var(--trapped)" strokeDasharray="4 3" />
            <text x={x(e.t) + 4} y={liqBot - 6} className="fill-[var(--trapped)] text-[11px] font-bold">−{money(e.usd)}</text>
          </g>
        ))}
        {r.firedAt != null && (
          <text x={x(r.firedAt) + 4} y={PAD.t + 12} className="fill-[var(--ink)] text-[12px] font-bold">Drain watch fires {hhmm(r.firedAt)}</text>
        )}
        {r.emptiedAt != null && (
          <text x={x(r.emptiedAt) - 4} y={PAD.t + 28} textAnchor="end" className="fill-[var(--trapped)] text-[12px] font-bold">Pool empty {hhmm(r.emptiedAt)}</text>
        )}
        <line x1={PAD.l} x2={W - PAD.r} y1={liqBot} y2={liqBot} stroke="var(--line)" />
        {[0, 0.25, 0.5, 0.75, 1].map((k) => {
          const t = t0 + k * (t1 - t0);
          return (
            <text key={k} x={x(t)} y={H - 10} textAnchor="middle" className="fill-[var(--muted)] text-[11px]">{hhmm(t)}</text>
          );
        })}
        <rect x={x(now)} y={PAD.t} width={Math.max(0, W - PAD.r - x(now))} height={liqBot - PAD.t} className="fill-[var(--panel)]" opacity={0.82} />
        <line x1={x(now)} x2={x(now)} y1={PAD.t - 6} y2={liqBot} stroke="var(--ink)" strokeWidth={2} />
      </svg>
    </div>
  );
}
