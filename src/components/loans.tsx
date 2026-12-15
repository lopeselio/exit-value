import Link from "next/link";
import { Sources } from "@/components/sources";
import { amount, pct, usd } from "@/lib/format";
import type { Loan } from "@/lib/kamino";

const QUOTED = { quote: "live Jupiter quote", model: "CoinGecko pool model", stable: "stablecoin", none: "Jupiter quote: no route for selling it all at once" } as const;

function Row({ k, v, tone = "" }: { k: string; v: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted">{k}</dt>
      <dd className={`num font-bold ${tone}`}>{v}</dd>
    </div>
  );
}

/** Loans (Kamino, Jupiter Lend) with the collateral valued at what it would actually sell for, and the liquidation line moved with it. */
export function Loans({ loans, sources }: { loans: Loan[]; sources: [string, string][] }) {
  if (loans.length === 0) return null;
  return (
    <section className="mt-14">
      <div className="mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <h2 className="section-title font-display">Loans at exit value</h2>
          <Sources items={sources} />
        </div>
        <p className="section-sub">
          Lending protocols value your collateral at an oracle price. A liquidator has to sell it into the same thin pools you would. Here is each
          loan with the collateral priced at what it would really fetch.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {loans.map((l) => {
          const haircut = l.depositUsd > 0 ? 1 - l.exitUsd / l.depositUsd : 0;
          const past = l.bufferAtExit <= 0;
          const main = l.collateral.slice().sort((a, b) => b.markUsd - a.markUsd)[0];
          return (
            <div key={l.obligation} className="border-sol rounded-lg p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-lg font-black">
                  {l.collateral.map((c) => c.symbol).join(" + ")} against {l.debt.map((d) => d.symbol).join(" + ")}
                </h3>
                <span className="num text-sm text-muted">{l.kind === "Lending" ? l.protocol : `${l.protocol} ${l.kind}, ${l.leverage.toFixed(1)}x`}</span>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <Row k={`Collateral at ${l.protocol}'s price`} v={usd(l.depositUsd)} />
                <Row k="Collateral if sold now" v={`${usd(l.exitUsd)} (−${pct(haircut)})`} tone={haircut > 0.2 ? "text-trapped" : haircut > 0.05 ? "text-thin" : "text-liquid"} />
                <Row k="Debt" v={usd(l.debtUsd)} />
                <Row k="Loan-to-value on paper" v={`${pct(l.ltvAtPrice)} (liquidation at ${pct(l.liquidationLtv, 0)})`} />
                <Row
                  k="Loan-to-value at exit value"
                  v={Number.isFinite(l.ltvAtExit) ? pct(l.ltvAtExit) : "no exit"}
                  tone={past ? "text-trapped" : l.bufferAtExit < 0.15 ? "text-thin" : "text-liquid"}
                />
                <Row k="You'd keep after repaying" v={`${usd(l.netAtExit)} of ${usd(l.netAtPrice)}`} tone={l.netAtExit < l.netAtPrice * 0.8 ? "text-thin" : ""} />
              </dl>
              <p className="mt-4 border-t border-line pt-3 text-sm">
                {past ? (
                  <>
                    <span className="font-bold text-trapped">Past the liquidation line at exit value.</span> {l.protocol} sees {pct(l.bufferAtPrice, 0)} of
                    headroom, but sold at what it would really fetch, the collateral no longer covers the loan&apos;s liquidation limit.
                  </>
                ) : (
                  <>
                    <span className="font-bold">Headroom before liquidation:</span> {pct(l.bufferAtPrice, 0)} at {l.protocol}&apos;s price,{" "}
                    <span className={l.bufferAtExit < 0.15 ? "font-bold text-thin" : "font-bold"}>{pct(l.bufferAtExit, 0)}</span> at exit value.
                  </>
                )}{" "}
                {main && (
                  <span className="text-muted">
                    {main.how === "none" ? `${amount(main.amount)} ${main.symbol}: ${QUOTED.none}.` : `${amount(main.amount)} ${main.symbol} priced with a ${QUOTED[main.how]}.`}
                  </span>
                )}
              </p>
              {main && main.how !== "stable" && (
                <Link
                  href={`/token/${main.mint}?sell=${Math.round(main.markUsd)}#exit-plan`}
                  className="mt-3 inline-block rounded-lg bg-exit px-3 py-2 text-sm font-extrabold text-on-exit hover:bg-exit-deep"
                >
                  Plan the {main.symbol} unwind
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
