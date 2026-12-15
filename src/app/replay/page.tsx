import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ReplayPlayer } from "@/components/replay-player";
import { Sources, SRC } from "@/components/sources";
import { usd } from "@/lib/format";
import { isSolanaAddress } from "@/lib/report";
import { FEATURED, loadReplay, PULL_RULE, type Replay } from "@/lib/replay";
import { unavailable } from "@/lib/coingecko";

export const metadata: Metadata = { title: "Replay a drained pool: Exit Value" };

const hhmm = (t: number) =>
  new Date(t * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";
const dur = (s: number) => `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`;

export default function ReplayPage({ searchParams }: PageProps<"/replay">) {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="page-title font-display">Replay a drained pool</h1>
      <p className="page-sub">
        Real pools from the last few days, rebuilt from CoinGecko liquidity events and price candles. At every moment we apply
        the same rule Drain watch runs on your wallet: more than {Math.round(PULL_RULE * 100)}% of a pool&apos;s liquidity pulled
        within 24 hours. Here&apos;s when it would have warned you, and how long you had to get out.
      </p>
      <Suspense fallback={<p className="mt-10 text-muted">Rebuilding the pool from CoinGecko data…</p>}>
        <Featured searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <Playbook />
      </Suspense>
      <p className="mt-10 max-w-3xl text-sm text-muted">
        How this is measured: liquidity before each withdrawal is the pool&apos;s liquidity now plus everything withdrawn after
        that moment, from CoinGecko&apos;s liquidity events. Swaps also move reserves, so pool sizes are estimates. Prices stop
        when the pool is empty: there&apos;s nothing left to sell into. This shows what the data says happened; it doesn&apos;t
        say who did it or why. Data by CoinGecko API.
      </p>
    </div>
  );
}

async function Featured({ searchParams }: { searchParams: PageProps<"/replay">["searchParams"] }) {
  const q = (await searchParams).pool;
  const pool = typeof q === "string" && isSolanaAddress(q) ? q : FEATURED[0];
  const r = await loadReplay(pool).catch(() => null);
  if (!r) return <p className="mt-10 font-bold text-trapped">{unavailable("Couldn't rebuild this pool from CoinGecko.")}</p>;

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-end gap-3"><h2 className="section-title font-display">{r.name}</h2><Sources items={[SRC.liquidityEvents, SRC.ohlcv]} /></div>
        <a className="text-sm font-bold text-exit-deep underline" href={`https://www.geckoterminal.com/solana/pools/${r.pool}`} target="_blank" rel="noreferrer">
          Pool on GeckoTerminal
        </a>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat k="Drain watch would fire" v={r.firedAt ? hhmm(r.firedAt) : "—"} />
        <Stat k="Pool empty" v={r.emptiedAt ? hhmm(r.emptiedAt) : "—"} tone="text-trapped" />
        <Stat k="Warning before it emptied" v={r.warningSec ? dur(r.warningSec) : "—"} tone="text-exit-deep" />
        <Stat k="Traded after the warning" v={usd(r.volumeAfterWarning)} />
      </dl>
      {r.priceAtFire != null && r.priceBeforeEmpty != null && (
        <p className="mt-4 max-w-3xl">
          After the first withdrawal the price {r.priceBeforeEmpty >= r.priceAtFire ? "kept climbing" : "slid"}:{" "}
          <span className="num font-bold">{((r.priceBeforeEmpty / r.priceAtFire - 1) * 100).toFixed(0)}%</span> by the moment the
          last of the liquidity left. On a price chart it looked fine. The liquidity said otherwise.
        </p>
      )}
      <div className="mt-6">
        <ReplayPlayer r={{ name: r.name, events: r.events, candles: r.candles, createdAt: r.createdAt, firedAt: r.firedAt, firedPct: r.firedPct, emptiedAt: r.emptiedAt }} />
      </div>
      <h3 className="sub-title mt-10">Liquidity events</h3>
      <table className="mt-2 w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            <th className="py-2 pr-3 font-normal">Time</th>
            <th className="py-2 pr-3 font-normal">Event</th>
            <th className="py-2 pr-3 text-right font-normal">Amount</th>
            <th className="py-2 pr-3 text-right font-normal">Share of pool</th>
            <th className="py-2 text-right font-normal">Transaction</th>
          </tr>
        </thead>
        <tbody>
          {r.events.filter((e) => e.usd >= 100).map((e) => (
            <tr key={e.tx + e.kind} className="border-b border-line/60">
              <td className="num py-2 pr-3">{hhmm(e.t)}</td>
              <td className={`py-2 pr-3 font-bold ${e.kind === "remove" ? "text-trapped" : "text-exit-deep"}`}>
                {e.kind === "remove" ? "Liquidity pulled" : "Liquidity added"}
                {e.t === r.firedAt ? " · Drain watch fires" : ""}
                {e.t === r.emptiedAt ? " · pool empty" : ""}
              </td>
              <td className="num py-2 pr-3 text-right">{usd(e.usd)}</td>
              <td className="num py-2 pr-3 text-right">{e.liquidityBefore > 0 ? `${Math.round((e.usd / e.liquidityBefore) * 100)}%` : "—"}</td>
              <td className="py-2 text-right">
                <a className="underline" href={`https://solscan.io/tx/${e.tx}`} target="_blank" rel="noreferrer">{e.tx.slice(0, 6)}…</a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

async function Playbook() {
  const all = (await Promise.all(FEATURED.map((p) => loadReplay(p).catch(() => null)))).filter((r): r is Replay => r != null);
  if (all.length < 2) return null;
  return (
    <section className="mt-14">
      <h2 className="section-title font-display">Same pattern, four pools, two days</h2>
      <p className="section-sub">Each pulled a slice of liquidity first and the rest hours later. Drain watch flags the first slice.</p>
      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-muted">
            <th className="py-2 pr-3 font-normal">Pool</th>
            <th className="py-2 pr-3 font-normal">Drain watch fires</th>
            <th className="py-2 pr-3 font-normal">Pool empty</th>
            <th className="py-2 pr-3 text-right font-normal">Warning</th>
            <th className="py-2 text-right font-normal">Liquidity pulled</th>
          </tr>
        </thead>
        <tbody>
          {all.map((r) => (
            <tr key={r.pool} className="border-b border-line/60">
              <td className="py-2 pr-3 font-bold">
                <Link className="underline" href={`/replay?pool=${r.pool}`}>{r.name}</Link>
              </td>
              <td className="num py-2 pr-3">{r.firedAt ? hhmm(r.firedAt) : "—"}</td>
              <td className="num py-2 pr-3">{r.emptiedAt ? hhmm(r.emptiedAt) : "—"}</td>
              <td className="num py-2 pr-3 text-right font-bold text-exit-deep">{r.warningSec ? dur(r.warningSec) : "—"}</td>
              <td className="num py-2 text-right">{usd(r.pulledUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Stat({ k, v, tone = "" }: { k: string; v: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-edge bg-panel p-3">
      <dt className="text-sm text-muted">{k}</dt>
      <dd className={`num mt-1 text-lg font-extrabold ${tone}`}>{v}</dd>
    </div>
  );
}
