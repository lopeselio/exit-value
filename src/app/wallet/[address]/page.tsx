import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AddressForm } from "@/components/address-form";
import { CoinGeckoError } from "@/lib/coingecko";
import type { Position, Tier } from "@/lib/exit";
import { amount, pct, short, usd } from "@/lib/format";
import { isSolanaAddress, loadReport } from "@/lib/report";

export default function WalletPage({ params }: PageProps<"/wallet/[address]">) {
  return (
    <div className="mx-auto max-w-5xl px-5 py-10">
      <Suspense fallback={<Skeleton />}>
        <WalletReport params={params} />
      </Suspense>
    </div>
  );
}

async function WalletReport({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isSolanaAddress(address)) notFound();

  let report;
  try {
    report = await loadReport(address);
  } catch (e) {
    const msg = e instanceof CoinGeckoError ? e.message : "Something went wrong loading this wallet.";
    return (
      <div>
        <AddressForm initial={address} compact />
        <p className="mt-10 text-sm text-trapped">{msg}</p>
      </div>
    );
  }

  const { markTotal, exitTotal, haircut, trappedUsd, positions } = report;
  const gap = markTotal - exitTotal;
  const trapped = positions.filter((p) => p.tier === "trapped");

  return (
    <div>
      <AddressForm initial={address} compact />

      <section className="mt-10">
        <p className="num text-xs text-muted">
          <a href={`https://solscan.io/account/${address}`} target="_blank" rel="noreferrer" className="hover:text-ink">
            {short(address)} ↗
          </a>
        </p>
        <div className="mt-4 grid gap-6 sm:grid-cols-3">
          <Stat label="Displayed value" value={usd(markTotal)} hint="Balance × last trade" />
          <Stat label="Exit value" value={usd(exitTotal)} hint="If sold now, after slippage + fees" strong />
          <Stat
            label="Liquidity haircut"
            value={`−${pct(haircut)}`}
            hint={`${usd(gap)} disappears on the way out`}
            tone={haircut >= 0.5 ? "trapped" : haircut >= 0.05 ? "thin" : "liquid"}
          />
        </div>
        <HaircutBar positions={positions} total={markTotal} />
        {trapped.length > 0 && (
          <p className="mt-4 text-sm text-muted">
            <span className="text-trapped">{trapped.length} trapped position{trapped.length > 1 ? "s" : ""}</span>{" "}
            worth {usd(trappedUsd)} on paper would lose more than half their value if sold.
          </p>
        )}
      </section>

      <section className="mt-12 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-3 font-normal">Token</th>
              <th className="py-2 pr-3 text-right font-normal">Displayed</th>
              <th className="py-2 pr-3 text-right font-normal">Pool liquidity</th>
              <th className="py-2 pr-3 text-right font-normal">Exit value</th>
              <th className="py-2 pr-3 text-right font-normal">Haircut</th>
              <th className="py-2 pr-3 text-right font-normal" title="Largest sale that moves the price less than 2%">
                Clean sell ≤2%
              </th>
              <th className="py-2 text-right font-normal" title="Unrealized PnL at displayed value → at exit value">
                Unrealized PnL
              </th>
            </tr>
          </thead>
          <tbody>
            {positions.map((p) => (
              <Row key={p.address} p={p} />
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-xs text-muted">
          Showing the top {report.holdingsShown} of {report.holdingsTotal} holdings by value. Exit value models each
          token&apos;s combined pool reserves as one constant-product pool with a 0.3% fee.
        </p>
      </section>
    </div>
  );
}

const TONE: Record<Tier, string> = {
  liquid: "text-liquid",
  thin: "text-thin",
  trapped: "text-trapped",
  unpriced: "text-muted",
};
const BG: Record<Tier, string> = {
  liquid: "bg-liquid",
  thin: "bg-thin",
  trapped: "bg-trapped",
  unpriced: "bg-muted",
};

function Stat({
  label, value, hint, strong, tone,
}: { label: string; value: string; hint: string; strong?: boolean; tone?: Tier }) {
  return (
    <div className="rounded-lg border border-line bg-panel p-5">
      <p className="text-xs text-muted">{label}</p>
      <p className={`num mt-2 text-3xl font-semibold tracking-tight ${tone ? TONE[tone] : strong ? "text-ink" : "text-ink/80"}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}

function HaircutBar({ positions, total }: { positions: Position[]; total: number }) {
  if (total <= 0) return null;
  const by = (t: Tier) => positions.filter((p) => p.tier === t).reduce((s, p) => s + p.markUsd, 0);
  const parts: [Tier, string, number][] = [
    ["liquid", "Liquid (<5% loss)", by("liquid")],
    ["thin", "Thin (5–50%)", by("thin")],
    ["trapped", "Trapped (>50%)", by("trapped")],
  ];
  return (
    <div className="mt-6">
      <div className="flex h-2 overflow-hidden rounded-full bg-line" role="img" aria-label="Share of displayed value by liquidity tier">
        {parts.map(([t, , v]) => (v > 0 ? <div key={t} className={BG[t]} style={{ width: `${(v / total) * 100}%` }} /> : null))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        {parts.map(([t, label, v]) => (
          <span key={t} className="flex items-center gap-1.5">
            <span className={`inline-block size-2 rounded-full ${BG[t]}`} />
            {label} <span className="num text-ink/80">{pct(v / total, 0)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Row({ p }: { p: Position }) {
  const pnl = (n: number | null) =>
    n == null ? <span className="text-muted">—</span> : <span className={n >= 0 ? "text-liquid" : "text-trapped"}>{usd(n, { signed: true })}</span>;
  return (
    <tr className="border-b border-line/60 align-top">
      <td className="py-3 pr-3">
        <div className="flex items-center gap-2">
          <span className={`inline-block size-2 shrink-0 rounded-full ${BG[p.tier]}`} title={p.tier} />
          <a
            href={`https://www.geckoterminal.com/solana/tokens/${p.address}`}
            target="_blank"
            rel="noreferrer"
            className="font-medium hover:underline"
          >
            {p.symbol}
          </a>
        </div>
        <p className="num mt-0.5 pl-4 text-xs text-muted">{amount(p.balance)}</p>
      </td>
      <td className="num py-3 pr-3 text-right">{usd(p.markUsd)}</td>
      <td className="num py-3 pr-3 text-right text-muted">{p.reserveUsd > 0 ? usd(p.reserveUsd) : "—"}</td>
      <td className="num py-3 pr-3 text-right font-medium">{usd(p.exitUsd)}</td>
      <td className={`num py-3 pr-3 text-right ${TONE[p.tier]}`}>{p.markUsd > 0 ? `−${pct(p.haircut)}` : "—"}</td>
      <td className="num py-3 pr-3 text-right text-muted">{p.reserveUsd > 0 ? usd(p.maxCleanSellUsd) : "—"}</td>
      <td className="num py-3 text-right text-xs">
        {p.unrealizedAtMark == null ? (
          <span className="text-muted">—</span>
        ) : (
          <>
            {pnl(p.unrealizedAtMark)} <span className="text-muted">→</span> {pnl(p.unrealizedAtExit)}
          </>
        )}
      </td>
    </tr>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-9 rounded-md bg-panel" />
      <div className="mt-14 grid gap-6 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 rounded-lg bg-panel" />
        ))}
      </div>
      <p className="mt-6 text-sm text-muted">Reading the pools…</p>
    </div>
  );
}
