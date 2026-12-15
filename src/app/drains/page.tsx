import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Sources, SRC } from "@/components/sources";
import { pct, short, usd } from "@/lib/format";
import { scanDrains } from "@/lib/drains";
import { PULL_RULE } from "@/lib/replay";
import { unavailable } from "@/lib/coingecko";

export const metadata: Metadata = { title: "Pools being drained right now: Exit Value" };

export default function DrainsPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="page-title font-display">Pools being drained right now</h1>
        <Sources items={[SRC.dexPools, SRC.liquidityEvents]} />
      </div>
      <p className="page-sub">
        The rugs in the replay didn&apos;t happen at once: a first pull, then the rest hours later. This runs the same Drain watch
        rule (more than {Math.round(PULL_RULE * 100)}% of a pool&apos;s liquidity pulled within 24 hours) over the busiest PumpSwap
        and Meteora pools now, so you can see the pattern while there&apos;s still time to leave.
      </p>
      <Suspense fallback={<p className="mt-10 text-muted">Scanning pools for liquidity being pulled…</p>}>
        <Scan />
      </Suspense>
      <p className="mt-8 max-w-3xl text-sm text-muted">
        Pool sizes 24 hours ago are estimated as liquidity now plus what was withdrawn since; swaps also move reserves. A pull
        is a fact from the chain, not a verdict: teams rebalance and migrate pools too. Data by CoinGecko API, refreshed hourly.
      </p>
    </div>
  );
}

function ago(sec: number) {
  const m = Math.max(1, Math.round(sec / 60));
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`;
}

async function Scan() {
  const s = await scanDrains().catch(() => null);
  if (!s) return <p className="mt-10 font-bold text-trapped">{unavailable("Couldn't scan pools right now.")}</p>;
  const draining = s.drains.filter((d) => d.status === "draining");
  const emptied = s.drains.filter((d) => d.status === "emptied");
  const now = s.scannedAt;

  return (
    <>
      <section className="mt-8 grid gap-4 sm:grid-cols-3">
        <Stat label="Pools scanned" value={String(s.scanned)} hint="Busiest PumpSwap and Meteora DAMM v2 pools by 24h volume" />
        <Stat label="Draining now" value={String(draining.length)} hint="Liquidity pulled, pool still open" tone="text-thin" />
        <Stat label="Emptied in 24h" value={String(emptied.length)} hint="Under 5% of the liquidity they had" tone="text-trapped" />
      </section>

      <section className="mt-12">
        <h2 className="section-title font-display">Draining: still time to leave</h2>
        <p className="section-sub">Sorted by how much of the pool has gone. If you hold one of these, check your exit before the next pull.</p>
        {draining.length === 0 ? (
          <p className="mt-4 rounded-lg border border-line bg-panel p-4"><span className="font-bold text-liquid">Nothing draining right now.</span> <span className="text-muted">Checked {s.scanned} pools.</span></p>
        ) : (
          <Rows rows={draining} now={now} />
        )}
      </section>

      {emptied.length > 0 && (
        <section className="mt-12">
          <h2 className="section-title font-display">Emptied in the last 24 hours</h2>
          <p className="section-sub">Too late for these. Replay one to see how much warning holders had.</p>
          <Rows rows={emptied.slice(0, 12)} now={now} />
          {emptied.length > 12 && <p className="mt-3 text-sm text-muted">And {emptied.length - 12} more emptied in the same 24 hours.</p>}
        </section>
      )}
    </>
  );
}

function Rows({ rows, now }: { rows: Awaited<ReturnType<typeof scanDrains>>["drains"]; now: number }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            <th className="py-2 pr-3 font-semibold">Pool</th>
            <th className="py-2 pr-3 text-right font-semibold">Liquidity 24h ago</th>
            <th className="py-2 pr-3 text-right font-semibold">Pulled</th>
            <th className="py-2 pr-3 text-right font-semibold">Left now</th>
            <th className="py-2 pr-3 text-right font-semibold">Pulls</th>
            <th className="py-2 pr-3 text-right font-semibold">Last pull</th>
            <th className="py-2 text-right font-semibold"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.pool} className="border-b border-line/60">
              <td className="py-3 pr-3">
                <Link href={d.mint ? `/token/${d.mint}` : `/replay?pool=${d.pool}`} className="font-bold hover:text-exit-deep">{d.name}</Link>
                <span className="ml-2 text-xs text-muted">
                  {d.dex === "pumpswap" ? "PumpSwap" : "Meteora"} pool {short(d.pool)}
                </span>
              </td>
              <td className="num py-3 pr-3 text-right">{usd(d.liquidityThenUsd)}</td>
              <td className={`num py-3 pr-3 text-right font-bold ${d.status === "emptied" ? "text-trapped" : "text-thin"}`}>
                {usd(d.pulledUsd)} ({pct(Math.min(d.pulledPct, 1))})
              </td>
              <td className="num py-3 pr-3 text-right">{d.reserveUsd < 1 ? "$0" : usd(d.reserveUsd)}</td>
              <td className="num py-3 pr-3 text-right">{d.pulls}</td>
              <td className="num py-3 pr-3 text-right">{ago(now - d.lastPullAt)}</td>
              <td className="py-3 text-right">
                <Link href={`/replay?pool=${d.pool}`} className="font-bold text-exit-deep underline">Replay</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-line bg-panel p-5">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className={`num mt-2 text-3xl font-bold ${tone ?? ""}`}>{value}</p>
      <p className="mt-1 text-sm text-muted">{hint}</p>
    </div>
  );
}
