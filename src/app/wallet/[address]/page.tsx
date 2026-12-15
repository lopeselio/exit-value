import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AddressForm } from "@/components/address-form";
import { ConnectWallet } from "@/components/connect-wallet";
import { DrainWatch } from "@/components/drain-watch";
import { HolderAlerts } from "@/components/holder-alerts";
import { Loans } from "@/components/loans";
import { LpPositions } from "@/components/lp-positions";
import { Share } from "@/components/share";
import { moodFor, Skip } from "@/components/skip";
import { CoinGeckoError } from "@/lib/coingecko";
import { isImpostor, walletGrade, type Position, type Report, type Tier, type WalletGrade } from "@/lib/exit";
import { loadDeadBags } from "@/lib/deadbags";
import { amount, pct, short, usd } from "@/lib/format";
import { loadInsights } from "@/lib/insights";
import { loadDefi } from "@/lib/defi";
import { loadSafety, type BackDoor } from "@/lib/safety";
import { Sources, SRC } from "@/components/sources";
import { isSolanaAddress, loadReport } from "@/lib/report";

export default function WalletPage({ params }: PageProps<"/wallet/[address]">) {
  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <Suspense fallback={<Skeleton />}>
        <WalletReport params={params} />
      </Suspense>
    </div>
  );
}

const TONE: Record<Tier, string> = { liquid: "text-liquid", thin: "text-thin", trapped: "text-trapped", unpriced: "text-muted" };
const BG: Record<Tier, string> = { liquid: "bg-liquid", thin: "bg-thin", trapped: "bg-trapped", unpriced: "bg-muted" };
const tierOf = (h: number): Tier => (h >= 0.5 ? "trapped" : h >= 0.05 ? "thin" : "liquid");

const GRADE_STYLE: Record<WalletGrade, string> = {
  A: "bg-exit text-on-exit",
  B: "bg-exit-deep text-on-exit",
  C: "bg-caution text-[#1a1203]",
  D: "bg-[#E07B00] text-white",
  F: "bg-alarm text-white",
};

const SKIP_SAYS = {
  chill: "Your exits are wide open. Skip is relaxed.",
  nervous: "Some of your exits are narrow. Skip is getting nervous.",
  escaping: "Most of this wallet can't get out at the displayed price. Skip has already dropped the tail and run.",
} as const;

async function WalletReport({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!isSolanaAddress(address)) notFound();

  let report: Report;
  try {
    report = await loadReport(address);
  } catch (e) {
    const msg = e instanceof CoinGeckoError ? e.message : "Something went wrong loading this wallet.";
    return (
      <div>
        <TopBar address={address} />
        <div className="mt-12 flex items-center gap-4">
          <Skip mood="nervous" size={120} />
          <p className="text-sm text-trapped">{msg}</p>
        </div>
      </div>
    );
  }

  const { markTotal, exitTotal, haircut, trappedUsd, positions } = report;
  const mood = moodFor(haircut);
  const grade = walletGrade(haircut);
  const trapped = positions.filter((p) => p.tier === "trapped");
  const quoted = positions.filter((p) => p.source !== "model");
  const shareText = `My Solana wallet says ${usd(markTotal)}. If I actually sold: ${usd(exitTotal)} (−${pct(haircut)}). What's yours really worth? Checked with Exit Value, data by @coingecko_api #LongTail @superteam`;

  return (
    <div>
      <TopBar address={address} />

      {/* Summary */}
      <section className="mt-8 grid items-center gap-6 md:grid-cols-[1fr_auto]">
        <div>
          <a
            href={`https://solscan.io/account/${address}`}
            target="_blank"
            rel="noreferrer"
            className="num text-sm text-muted hover:text-ink"
          >
            {short(address)} on Solscan ↗
          </a>
          <div className="mt-3 flex items-center gap-4">
            <div className={`flex size-16 shrink-0 items-center justify-center rank-glow rounded-xl border border-edge font-display text-4xl font-black ${GRADE_STYLE[grade]}`} aria-label={`Exit grade ${grade}`} title="Exit grade: how much of the displayed value survives a sale">
              {grade}
            </div>
            <h1 className="font-display text-3xl font-black tracking-tight sm:text-[40px] sm:leading-[1.05]">
              {usd(markTotal)} on paper. {usd(exitTotal)} if you sold.
            </h1>
          </div>
          <p className="mt-2 text-sm text-muted">{SKIP_SAYS[mood]}</p>
          {quoted.length > 0 && (
            <p className="mt-1 text-sm text-muted">
              Top {quoted.length} position{quoted.length > 1 ? "s" : ""} priced with live Jupiter sell quotes; the rest estimated from their CoinGecko pool liquidity.
            </p>
          )}
        </div>
        <Skip mood={mood} size={200} className={mood === "escaping" ? "wiggle" : ""} />
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Displayed value" value={usd(markTotal)} hint="Balance at the last trade price" sources={[SRC.balances]} />
        <Stat label="Exit value" value={usd(exitTotal)} hint="If sold now, after slippage and fees" highlight sources={[SRC.jupiter, SRC.reserves]} />
        <Stat label="Lost on the way out" value={`−${pct(haircut)}`} hint={`${usd(markTotal - exitTotal)} disappears on the way out`} tone={tierOf(haircut)} sources={[SRC.balances, SRC.jupiter, SRC.reserves]} />
      </section>
      <HaircutBar positions={positions} total={markTotal} exit={exitTotal} />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {trapped.length > 0 ? (
            <>
              <span className="text-trapped">{trapped.length} trapped position{trapped.length > 1 ? "s" : ""}</span> worth {usd(trappedUsd)} on
              paper would lose more than half their value if sold.
            </>
          ) : (
            "No trapped positions."
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {report.trappedUsd + positions.filter((p) => p.tier === "thin").length > 0 && (
            <Link href={`/wallet/${address}/rescue`} className="inline-flex h-9 items-center rounded-md border border-edge bg-exit px-3 text-sm font-extrabold text-on-exit hover:bg-exit-deep">
              Rescue plan
            </Link>
          )}
          <Share wallet={address} text={shareText} />
          <a href={`/api/wallet/${address}/csv`} className="inline-flex h-9 items-center rounded-md border border-line bg-panel px-3 text-sm font-semibold hover:bg-panel-2" download>
            Download CSV
          </a>
        </div>
      </div>

      {/* Reality check against Jupiter */}
      {quoted.length > 0 && (
        <section className="mt-14">
          <SectionTitle
            title="Reality check: live sell routes"
            sub="Your biggest positions, priced with a real Jupiter quote for selling the whole balance into USDC right now. The pool estimate shows what the liquidity alone suggests. No route means there's no way out on-chain at all."
            sources={[SRC.jupiter, SRC.reserves]}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-sm text-muted">
                  <th className="py-2 pr-3 font-normal">Token</th>
                  <th className="py-2 pr-3 text-right font-normal">Displayed</th>
                  <th className="py-2 pr-3 text-right font-normal">Pool estimate</th>
                  <th className="py-2 pr-3 text-right font-normal">Jupiter quote</th>
                  <th className="py-2 text-right font-normal">Route</th>
                </tr>
              </thead>
              <tbody>
                {quoted.map((p) => (
                  <tr key={p.address} className="border-b border-line/60">
                    <td className="py-2.5 pr-3 font-bold">
                      <Link href={`/token/${p.address}`} className="hover:text-exit-deep">{p.symbol}</Link>
                    </td>
                    <td className="num py-2.5 pr-3 text-right">{usd(p.markUsd)}</td>
                    <td className="num py-2.5 pr-3 text-right text-muted">{usd(p.modelExitUsd)}</td>
                    <td className={`num py-2.5 pr-3 text-right font-medium ${TONE[p.tier]}`}>
                      {p.source === "quote" ? `${usd(p.exitUsd)} (−${pct(p.haircut)})` : "No route"}
                    </td>
                    <td className="py-2.5 text-right text-sm text-muted">{p.route.slice(0, 3).join(" → ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Lending and liquidity positions, valued on the way out */}
      <Suspense fallback={<p className="mt-12 text-sm text-muted">Checking Kamino loans and Meteora positions…</p>}>
        <DefiSection address={address} />
      </Suspense>

      {/* Deeper checks stream in after the summary */}
      <Suspense fallback={<p className="mt-12 text-sm text-muted">Checking the exit queue and pool health…</p>}>
        <InsightSections address={address} report={report} />
      </Suspense>

      {/* Back doors and fake exits */}
      <Suspense fallback={<p className="mt-12 text-sm text-muted">Checking for back doors and fake exits…</p>}>
        <SafetySection address={address} />
      </Suspense>

      {/* All positions */}
      <section className="mt-14">
        <SectionTitle title="Every position" sub="Sorted by displayed value. Q marks a live Jupiter quote; the rest are estimated from each token's pool liquidity." />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-sm text-muted">
                <th className="py-2 pr-3 font-normal">Token</th>
                <th className="py-2 pr-3 text-right font-normal">Displayed</th>
                <th className="py-2 pr-3 text-right font-normal">Pool liquidity</th>
                <th className="py-2 pr-3 text-right font-normal">Exit value</th>
                <th className="py-2 pr-3 text-right font-normal">Lost</th>
                <th className="py-2 pr-3 text-right font-normal" title="Largest sale that moves the price less than 2%">Sells cleanly up to</th>
                <th className="py-2 text-right font-normal" title="Profit on paper → profit if you actually sold">Profit: paper → sold</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => (
                <Row key={p.address} p={p} />
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-muted">
          Showing the top {report.holdingsShown} of {report.holdingsTotal} holdings by value.
        </p>
      </section>
    </div>
  );
}

async function InsightSections({ address, report }: { address: string; report: Report }) {
  const [{ queue, drain }, dead] = await Promise.all([
    loadInsights(address, report.positions),
    loadDeadBags(address).catch(() => null),
  ]);

  return (
    <>
      {/* Exit queue */}
      {queue.length > 0 && (
        <section className="mt-14">
          <SectionTitle
            title="Exit queue"
            sub="Who else is waiting at the same exit. If the bigger holders sell first, they drain the pool before you get there."
            sources={[SRC.holders, SRC.reserves]}
          />
          <div className="grid gap-4 md:grid-cols-3">
            {queue.map((q) => {
              const worst = q.aheadCount > 0 ? Math.min(q.exitAfterAhead, q.exitAfterTop3) : q.exitAfterTop3;
              const loss = q.markUsd > 0 ? 1 - worst / q.markUsd : 0;
              return (
                <div key={q.address} className="border-sol rounded-lg p-5">
                  <div className="flex items-baseline justify-between">
                    <h3 className="font-display text-lg font-black">
                      <Link href={`/token/${q.address}`} className="hover:text-exit-deep">{q.symbol}</Link>
                    </h3>
                    <span className="num text-sm text-muted">{q.yourRank ? `you're holder #${q.yourRank}` : "not a top-20 holder"}</span>
                  </div>
                  <dl className="mt-4 space-y-2 text-sm">
                    <Line k="Displayed" v={usd(q.markUsd)} />
                    <Line k="If you sell first" v={usd(q.exitUsd)} />
                    <Line k="If the 3 biggest other holders sell first" v={usd(q.exitAfterTop3)} tone={tierOf(1 - q.exitAfterTop3 / q.markUsd)} />
                    {q.aheadCount > 0 && (
                      <Line k={`If all ${q.aheadCount} bigger holders sell first`} v={usd(q.exitAfterAhead)} tone={tierOf(1 - q.exitAfterAhead / q.markUsd)} />
                    )}
                  </dl>
                  <p className="mt-4 text-sm leading-relaxed text-muted">
                    {q.aheadCount > 0 ? `${q.aheadCount} holders with ${usd(q.aheadUsd)} sit ahead of you. ` : ""}
                    Worst case you keep <span className={TONE[tierOf(loss)]}>{pct(1 - loss, 0)}</span> of the displayed value.
                  </p>
                  <p className="mt-3 border-t border-line pt-3 text-sm">
                    <span className="font-bold">Exit plan:</span>{" "}
                    {q.exitUsd <= 0
                      ? "no sell route right now, so there are no clean chunks to plan."
                      : q.plan.days === Infinity
                      ? "no buyers in the last 24h to sell into."
                      : `${q.plan.chunks} chunks of ${usd(Math.min(q.plan.chunkUsd, q.markUsd))}, about ${q.plan.days < 1 ? "under a day" : `${Math.ceil(q.plan.days)} days`} at ${usd(q.plan.perDayUsd)}/day.`}{" "}
                    <Link href={`/token/${q.address}?sell=${Math.round(q.markUsd)}#exit-plan`} className="font-bold text-exit-deep underline">
                      Run this plan
                    </Link>
                  </p>
                </div>
              );
            })}
          </div>
          <div className="mt-6">
            <HolderAlerts wallet={address} />
          </div>
        </section>
      )}

      {/* Drain watch */}
      <section className="mt-14">
        <SectionTitle
          title="Drain watch"
          sub="Signs that the pools you'd sell into are getting thinner: liquidity being pulled, sellers piling in, prices sliding."
          sources={[SRC.pools, SRC.liquidityEvents]}
        />
        <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
          <div className="space-y-2">
            {drain.map((d) => (
              <div key={d.address} className="flex items-start justify-between gap-4 rounded-lg border border-line bg-panel p-4">
                <div>
                  <p className="font-medium">
                    {d.symbol}{" "}
                    <span className="text-sm text-muted">{d.topPool ? `· main pool on ${d.topPool.dex}` : ""}</span>
                  </p>
                  {d.reasons.length > 0 ? (
                    <ul className="mt-1 space-y-0.5 text-sm text-muted">
                      {d.reasons.map((r) => (
                        <li key={r}>• {r}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-muted">No warning signs right now.</p>
                  )}
                  {d.removed24hUsd != null && (
                    <p className="num mt-1 text-sm text-muted">
                      {d.removed24hUsd === 0 && !d.added24hUsd ? (
                        "No liquidity added or removed in the last 24h"
                      ) : (
                        <>
                          24h liquidity: <span className="text-liquid">+{usd(d.added24hUsd ?? 0)}</span> /{" "}
                          <span className="text-trapped">−{usd(d.removed24hUsd)}</span>
                        </>
                      )}
                    </p>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-sm font-semibold ${
                    d.status === "draining" ? "bg-trapped/15 text-trapped" : d.status === "watch" ? "bg-thin/15 text-thin" : "bg-liquid/15 text-liquid"
                  }`}
                >
                  {d.status}
                </span>
              </div>
            ))}
          </div>
          <DrainWatch
            wallet={address}
            current={report.positions.slice(0, 40).map((p) => ({
              address: p.address, symbol: p.symbol, reserveUsd: p.reserveUsd, markUsd: p.markUsd, exitUsd: p.modelExitUsd,
              tier: p.markUsd > 0 ? tierOf(1 - p.modelExitUsd / p.markUsd) : "unpriced",
            }))}
          />
        </div>
      </section>

      {/* Dead bags */}
      {dead && dead.count > 0 && (
        <section className="mt-14">
          <SectionTitle
            title="Dead bags"
            sub="Tokens worth less than $1 each. They clutter your wallet, and each one keeps a token account open that locks up a little SOL rent."
          />
          <div className="overflow-hidden rounded-lg border border-edge bg-panel">
            <div className="caution-tape h-2" />
            <div className="grid gap-6 p-5 md:grid-cols-[auto_1fr] md:items-center">
              <div>
                <p className="num font-display text-4xl font-black">{dead.count}</p>
                <p className="text-sm text-muted">dead token{dead.count > 1 ? "s" : ""}</p>
              </div>
              <div>
                <p>
                  Closing their token accounts would return about{" "}
                  <span className="num font-bold">{dead.rentSol.toFixed(4)} SOL</span>
                  {dead.rentUsd > 0 ? <> ({usd(dead.rentUsd)})</> : null} in rent. Burn or sell the leftovers first; a token account
                  can only be closed when it&apos;s empty.
                </p>
                <p className="mt-2 text-sm text-muted">
                  {dead.tokens.map((t) => t.symbol).join(", ")}
                  {dead.count > dead.tokens.length ? ` and ${dead.count - dead.tokens.length} more` : ""}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}

async function DefiSection({ address }: { address: string }) {
  const d = await loadDefi(address);
  return (
    <>
      <Loans loans={d.loans} sources={[SRC.kamino, SRC.jupLend, SRC.token, SRC.jupiter, SRC.reserves]} />
      <LpPositions positions={d.lps} sources={[SRC.meteora, SRC.orca, SRC.token, SRC.jupiter, SRC.reserves]} />
      {d.unavailable.length > 0 && (
        <p className="mt-10 text-sm text-muted">Couldn&apos;t read {d.unavailable.join(" and ")} positions right now.</p>
      )}
    </>
  );
}

async function SafetySection({ address }: { address: string }) {
  const s = await loadSafety(address);
  const poisoned = s.fakeExits.filter((f) => f.youPaidIt);
  return (
    <section className="mt-14 grid gap-8 lg:grid-cols-2">
      <div>
        <SectionTitle
          title="Back doors"
          sub="Ways someone else can move your tokens, or tax and block your exit, without your signature. Read straight from Solana."
        />
        {s.backDoors.length === 0 ? (
          <p className="rounded-lg border border-line bg-panel p-4">
            <span className="font-bold text-liquid">No back doors found.</span>{" "}
            <span className="text-muted">
              Checked {s.scannedAccounts} token accounts for spending approvals and token-level traps.
            </span>
          </p>
        ) : (
          <>
            <ul className="space-y-2">{s.backDoors.slice(0, 5).map((b, i) => backDoor(b, i))}</ul>
            {s.backDoors.length > 5 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-sm font-bold text-exit-deep">Show {s.backDoors.length - 5} more</summary>
                <ul className="mt-2 space-y-2">{s.backDoors.slice(5).map((b, i) => backDoor(b, i + 5))}</ul>
              </details>
            )}
          </>
        )}
        {s.backDoors.some((b) => b.kind === "delegate") && (
          <p className="mt-2 text-sm text-muted">Revoke delegate approvals from your wallet app&apos;s security settings or any token-approval revoker.</p>
        )}
      </div>

      <div>
        <SectionTitle
          title="Fake exits"
          sub="Address poisoning: look-alike addresses that copy the first and last characters of someone you pay, hoping you paste theirs next time."
        />
        {s.fakeExits.length === 0 ? (
          <p className="rounded-lg border border-line bg-panel p-4">
            <span className="font-bold text-liquid">No look-alike addresses.</span>{" "}
            <span className="text-muted">Scanned {s.scannedTransfers} token transfers from the last 30 days.</span>
          </p>
        ) : (
          <>
            {poisoned.length > 0 && (
              <p className="mb-3 rounded-lg border border-edge bg-alarm px-3 py-2 font-bold text-white">
                You sent funds to {poisoned.length} look-alike address{poisoned.length > 1 ? "es" : ""}. Check these payments.
              </p>
            )}
            <ul className="space-y-2">
              {s.fakeExits.slice(0, 6).map((f) => (
                <li key={f.lookalike} className="rounded-lg border border-edge bg-panel p-4 text-sm">
                  <p className="num">
                    <span className="font-bold text-trapped">{f.lookalike.slice(0, 6)}…{f.lookalike.slice(-6)}</span>{" "}
                    <span className="text-muted">imitates</span>{" "}
                    <span className="font-bold">{f.mimics.slice(0, 6)}…{f.mimics.slice(-6)}</span>
                  </p>
                  <p className="mt-1 text-muted">
                    First seen {f.firstSeen ? new Date(f.firstSeen).toUTCString().slice(5, 16) : "recently"}
                    {f.youPaidIt ? ". You've already sent tokens to it." : ". Never copy addresses from your transaction history."}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-2 text-sm text-muted">Token transfers only; native SOL transfers aren&apos;t covered yet.</p>
      </div>
      {s.errors.length > 0 && <p className="text-sm text-thin lg:col-span-2">{s.errors.join(" ")}</p>}
    </section>
  );
}

function TopBar({ address }: { address: string }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="flex-1">
        <AddressForm initial={address} />
      </div>
      <ConnectWallet />
    </div>
  );
}

function SectionTitle({ title, sub, sources }: { title: string; sub: string; sources?: [string, string][] }) {
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-end gap-3">
        <h2 className="section-title font-display">{title}</h2>
        {sources && <Sources items={sources} />}
      </div>
      <p className="section-sub">{sub}</p>
    </div>
  );
}

function Line({ k, v, tone }: { k: string; v: string; tone?: Tier }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{k}</dt>
      <dd className={`num ${tone ? TONE[tone] : ""}`}>{v}</dd>
    </div>
  );
}

function Stat({ label, value, hint, highlight, tone, sources }: { label: string; value: string; hint: string; highlight?: boolean; tone?: Tier; sources?: [string, string][] }) {
  return (
    <div className={`rounded-lg p-5 ${highlight ? "border-sol" : "border border-line bg-panel"}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-muted">{label}</p>
        {sources && <Sources items={sources} align="right" />}
      </div>
      <p className={`num mt-2 text-3xl font-semibold tracking-tight ${tone ? TONE[tone] : ""}`}>{value}</p>
      <p className="mt-1 text-sm text-muted">{hint}</p>
    </div>
  );
}

function HaircutBar({ positions, total, exit }: { positions: Position[]; total: number; exit: number }) {
  if (total <= 0) return null;
  const by = (t: Tier) => positions.filter((p) => p.tier === t).reduce((s, p) => s + p.markUsd, 0);
  const parts: [Tier, string, number][] = [
    ["liquid", "Liquid (<5% loss)", by("liquid")],
    ["thin", "Thin (5–50%)", by("thin")],
    ["trapped", "Trapped (>50%)", by("trapped")],
  ];
  return (
    <div className="pane mt-5 p-4">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-bold">Exit health</span>
        <span className="num">
          <span className="font-bold text-exit">{usd(exit)}</span>
          <span className="text-muted"> / {usd(total)} · {pct(exit / total, 0)} survives a sale</span>
        </span>
      </div>
      <div className="hp-track mt-2" role="img" aria-label={`Exit health: ${pct(exit / total, 0)} of the displayed value survives a sale`}>
        <div className="hp-fill" style={{ width: `${Math.max(1, Math.min(100, (exit / total) * 100))}%` }} />
        <div className="hp-ticks" />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        {parts.map(([t, label, v]) => (
          <span key={t} className="flex items-center gap-1.5">
            <span className={`inline-block size-2 rounded-full ${BG[t]}`} />
            {label} <span className="num text-muted-strong">{pct(v / total, 0)}</span>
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
          <Link href={`/token/${p.address}`} className="font-bold hover:text-exit-deep">
            {p.symbol}
          </Link>
          {isImpostor(p) && (
            <span className="rounded bg-alarm px-1.5 text-xs font-bold text-white" title={`Not the real ${p.symbol}: a different token using its name`}>
              impostor
            </span>
          )}
        </div>
        <p className="num mt-0.5 pl-4 text-sm text-muted">{amount(p.balance)}</p>
      </td>
      <td className="num py-3 pr-3 text-right">{usd(p.markUsd)}</td>
      <td className="num py-3 pr-3 text-right text-muted">{p.reserveUsd > 0 ? usd(p.reserveUsd) : "—"}</td>
      <td className="num py-3 pr-3 text-right font-medium">
        {p.source === "no-route" ? <span className="text-trapped">no route</span> : usd(p.exitUsd)}
        {p.source === "quote" && <span className="ml-1 align-super text-xs text-lime" title="Live Jupiter quote">Q</span>}
      </td>
      <td className={`num py-3 pr-3 text-right ${TONE[p.tier]}`}>{p.markUsd > 0 ? `−${pct(p.haircut)}` : "—"}</td>
      <td className="num py-3 pr-3 text-right text-muted">{p.reserveUsd > 0 ? usd(p.maxCleanSellUsd) : "—"}</td>
      <td className="num py-3 text-right text-sm">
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
    <div>
      <div className="h-11 animate-pulse rounded-md bg-panel" />
      <div className="mt-10 flex items-center gap-6">
        <Skip mood="nervous" size={140} className="wiggle" />
        <p className="text-sm text-muted">Skip is sniffing out the exits…</p>
      </div>
      <div className="mt-8 grid animate-pulse gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 rounded-lg bg-panel" />
        ))}
      </div>
    </div>
  );
}

function backDoor(b: BackDoor, i: number) {
  return (
    <li key={`${b.kind}-${b.mint}-${i}`} className="rounded-lg border border-edge bg-panel p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-bold">
          <Link href={`/token/${b.mint}`} className="hover:text-exit-deep">{b.symbol}</Link>{" "}
          <span className="text-sm font-semibold text-trapped">
            {b.kind === "delegate" ? "delegate approval" : b.kind === "permanent-delegate" ? "permanent delegate" : b.kind.replace("-", " ")}
          </span>
        </p>
        {b.atRiskUsd > 0.01 && (
          <span className="num font-bold text-trapped">
            {b.kind === "transfer-fee" ? `${usd(b.atRiskUsd)} exit tax on a full sale` : `${usd(b.atRiskUsd)} exposed`}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-muted">{b.detail}</p>
      {b.who && <p className="num mt-1 text-sm text-muted">Controlled by {short(b.who)}</p>}
    </li>
  );
}
