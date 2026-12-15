import Link from "next/link";
import { Sources } from "@/components/sources";
import { STABLES } from "@/lib/exit";
import { amount, pct, usd } from "@/lib/format";
import type { LpPosition } from "@/lib/legs";

/** Liquidity positions valued on the way out: withdraw, then sell each side into USDC. */
export function LpPositions({ positions, sources }: { positions: LpPosition[]; sources: [string, string][] }) {
  if (positions.length === 0) return null;
  return (
    <section className="mt-14">
      <div className="mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <h2 className="section-title font-display">Liquidity positions at exit value</h2>
          <Sources items={sources} />
        </div>
        <p className="section-sub">
          A liquidity position is shown at the price of the tokens inside it. Pull it out and you hold those tokens, and the thin side still
          has to be sold. Here is what each position would fetch, side by side.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="py-2 pr-3 font-normal">Position</th>
              <th className="py-2 pr-3 font-normal">Inside it</th>
              <th className="py-2 pr-3 text-right font-normal">On paper</th>
              <th className="py-2 pr-3 text-right font-normal">Withdraw and sell</th>
              <th className="py-2 text-right font-normal">Lost</th>
            </tr>
          </thead>
          <tbody>
            {positions.map((p) => {
              const lost = p.markUsd > 0 ? 1 - p.exitUsd / p.markUsd : 0;
              const thin = p.legs.filter((l) => l.markUsd > 0 && !STABLES.has(l.mint) && l.how !== "stable").sort((a, b) => a.exitUsd / (a.markUsd || 1) - b.exitUsd / (b.markUsd || 1))[0];
              return (
                <tr key={p.id} className="border-b border-line/60 align-top">
                  <td className="py-3 pr-3">
                    <span className="font-bold">{p.name}</span>
                    <span className="block text-xs text-muted">
                      {p.protocol}
                      {p.inRange === false ? ", out of range" : ""}
                      {p.lockedPct > 0.5 ? `, ${p.lockedPct.toFixed(p.lockedPct > 99 ? 1 : 0)}% locked forever` : ""}
                    </span>
                  </td>
                  <td className="num py-3 pr-3 text-muted">
                    {p.legs.filter((l) => l.amount > 0).map((l) => (
                      <span key={l.mint} className="block">
                        {amount(l.amount)} {l.symbol}: {usd(l.markUsd)} →{" "}
                        <span className={l.exitUsd < l.markUsd * 0.9 ? "text-trapped" : "text-ink"}>{l.how === "none" && l.markUsd > 0 ? "no route" : usd(l.exitUsd)}</span>
                      </span>
                    ))}
                    {p.feesUsd > 0.5 && <span className="block">Unclaimed fees: {usd(p.feesUsd)}</span>}
                  </td>
                  <td className="num py-3 pr-3 text-right">{usd(p.markUsd)}</td>
                  <td className="num py-3 pr-3 text-right font-bold">{usd(p.exitUsd)}</td>
                  <td className={`num py-3 text-right font-bold ${lost > 0.2 ? "text-trapped" : lost > 0.05 ? "text-thin" : "text-liquid"}`}>
                    −{pct(lost)}
                    {thin && thin.markUsd >= 50 && (
                      <Link href={`/token/${thin.mint}?sell=${Math.round(thin.markUsd)}#exit-plan`} className="mt-1 block text-xs font-bold text-exit-deep underline">
                        Plan the {thin.symbol} exit
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
