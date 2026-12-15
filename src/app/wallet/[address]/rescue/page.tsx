import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Sources, SRC } from "@/components/sources";
import { pct, short, usd } from "@/lib/format";
import { isSolanaAddress } from "@/lib/report";
import { loadRescue } from "@/lib/rescue";
import { unavailable } from "@/lib/coingecko";

export const metadata: Metadata = { title: "Rescue plan: Exit Value" };

export default function RescuePage({ params }: { params: Promise<{ address: string }> }) {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="page-title font-display">Rescue plan</h1>
        <Sources items={[SRC.balances, SRC.jupiter, SRC.reserves, SRC.pools]} />
      </div>
      <p className="page-sub">
        Every position that loses money on the way out, and how much of it you get back by leaving slowly: chunks the pools can
        absorb, at a pace real buyers can take, instead of selling everything at once.
      </p>
      <Suspense fallback={<p className="mt-10 text-muted">Working out the way out of each position…</p>}>
        <Plan params={params} />
      </Suspense>
      <p className="mt-8 max-w-3xl text-sm text-muted">
        &ldquo;Sell now&rdquo; uses live Jupiter quotes for your biggest positions and pool liquidity for the rest. &ldquo;Slowly&rdquo;
        assumes buyers refill the pools between chunks at today&apos;s pace, which a draining pool won&apos;t do. Estimates, not quotes.
      </p>
    </div>
  );
}

function days(d: number) {
  if (!Number.isFinite(d)) return "no buyers";
  if (d < 1) return "under a day";
  return `${Math.ceil(d)} days`;
}

async function Plan({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isSolanaAddress(address)) notFound();
  const r = await loadRescue(address).catch(() => null);
  const back = (
    <Link href={`/wallet/${address}`} className="mt-6 inline-block text-sm font-bold text-exit-deep underline">
      Back to the full report for {short(address)}
    </Link>
  );
  if (!r) return <p className="mt-10 font-bold text-trapped">{unavailable("Couldn't load this wallet.")}</p>;
  if (r.rows.length === 0)
    return (
      <p className="mt-10 rounded-lg border border-line bg-panel p-4">
        <span className="font-bold text-liquid">Nothing to rescue.</span> <span className="text-muted">Every position sells within 5% of its displayed value.</span>
      </p>
    );

  const recovered = r.planUsd - r.dumpUsd;
  return (
    <>
      {back}
      <section className="mt-8 grid gap-4 sm:grid-cols-3">
        <Stat label="Sell everything now" value={usd(r.dumpUsd)} hint={`of ${usd(r.markUsd)} displayed, −${pct(1 - r.dumpUsd / r.markUsd)}`} tone="text-trapped" />
        <Stat label="Leave slowly" value={usd(r.planUsd)} hint={`−${pct(1 - r.planUsd / r.markUsd)} of displayed value`} tone="text-liquid" />
        <Stat label="Patience recovers" value={`+${usd(recovered)}`} hint={`across ${r.rows.length} position${r.rows.length > 1 ? "s" : ""}`} highlight />
      </section>

      <section className="mt-12">
        <h2 className="section-title font-display">Position by position</h2>
        <p className="section-sub">Biggest losses first. Open a plan to sell the first chunk into USDC or swap it into a tokenized stock, signed in your wallet.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th className="py-2 pr-3 font-semibold">Token</th>
                <th className="py-2 pr-3 text-right font-semibold">Displayed</th>
                <th className="py-2 pr-3 text-right font-semibold">Sell now</th>
                <th className="py-2 pr-3 text-right font-semibold" title="Each chunk under 2% price impact plus the pool fee">Leave slowly</th>
                <th className="py-2 pr-3 text-right font-semibold">Chunks, time at buyers&apos; pace</th>
                <th className="py-2 text-right font-semibold"></th>
              </tr>
            </thead>
            <tbody>
              {r.rows.map(({ p, dumpUsd, planUsd, chunkUsd, chunks, days: d }) => (
                <tr key={p.address} className="border-b border-line/60">
                  <td className="py-3 pr-3 font-bold">{p.symbol}</td>
                  <td className="num py-3 pr-3 text-right">{usd(p.markUsd)}</td>
                  <td className="num py-3 pr-3 text-right text-trapped">
                    {p.source === "no-route" ? "No route" : `${usd(dumpUsd)} (−${pct(1 - dumpUsd / p.markUsd)})`}
                  </td>
                  <td className="num py-3 pr-3 text-right font-bold text-liquid">
                    {usd(planUsd)} (−{pct(1 - planUsd / p.markUsd)})
                  </td>
                  <td className="num py-3 pr-3 text-right text-muted">
                    {chunks} × {usd(chunkUsd)}, {days(d)}
                  </td>
                  <td className="py-3 text-right">
                    <Link href={`/token/${p.address}?sell=${Math.round(p.markUsd)}#exit-plan`} className="font-bold text-exit-deep underline">
                      Open plan
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function Stat({ label, value, hint, tone, highlight }: { label: string; value: string; hint: string; tone?: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg p-5 ${highlight ? "border-sol" : "border border-line bg-panel"}`}>
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className={`num mt-2 text-3xl font-bold ${tone ?? ""}`}>{value}</p>
      <p className="mt-1 text-sm text-muted">{hint}</p>
    </div>
  );
}
