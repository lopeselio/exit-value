import Link from "next/link";
import { notFound } from "next/navigation";
import { Sources, SRC } from "@/components/sources";
import { Suspense } from "react";
import { ExitPlanner } from "@/components/exit-planner";
import { OnchainExitPrice } from "@/components/onchain-exit-price";
import { pda, readExitPrice } from "@/lib/onchain/program";
import { PublicKey } from "@solana/web3.js";
import { Skip } from "@/components/skip";
import { CoinGeckoError, unavailable } from "@/lib/coingecko";
import { pct, short, usd } from "@/lib/format";
import { quoteSellToUsdc } from "@/lib/jupiter";
import { isSolanaAddress } from "@/lib/report";
import { loadTokenReport, type Grade, type Severity } from "@/lib/token";

export default function TokenPage({ params, searchParams }: PageProps<"/token/[mint]">) {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <Suspense
        fallback={
          <div className="flex items-center gap-5">
            <Skip mood="nervous" size={150} className="wiggle" />
            <p className="text-muted">Skip is testing the exits with real sell quotes…</p>
          </div>
        }
      >
        <TokenReportView params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const GRADE_STYLE: Record<Grade, string> = {
  A: "bg-exit text-on-exit",
  B: "bg-exit-deep text-on-exit",
  C: "bg-caution text-[#1a1203]",
  D: "bg-[#E07B00] text-white",
  F: "bg-alarm text-white",
};
const GRADE_WORDS: Record<Grade, string> = {
  A: "Wide-open exit",
  B: "Clear exit",
  C: "Narrow exit",
  D: "Hard to get out",
  F: "Trap",
};
const SEV: Record<Severity, { mark: string; cls: string }> = {
  bad: { mark: "✕", cls: "bg-alarm text-white" },
  warn: { mark: "!", cls: "bg-caution text-[#1a1203]" },
  ok: { mark: "✓", cls: "bg-exit text-on-exit" },
};

async function TokenReportView({
  params,
  searchParams,
}: {
  params: Promise<{ mint: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { mint } = await params;
  const sell = Number((await searchParams).sell);
  if (!isSolanaAddress(mint)) notFound();

  let t;
  try {
    t = await loadTokenReport(mint);
  } catch (e) {
    return (
      <div className="flex items-center gap-5">
        <Skip mood="nervous" size={150} />
        <p className="text-trapped">
          {e instanceof CoinGeckoError && e.status === 404 ? "CoinGecko has no Solana token at this address. Check the mint and try again." : unavailable("Couldn't load this token.")}
        </p>
      </div>
    );
  }

  const mood = t.grade === "A" || t.grade === "B" ? "chill" : t.grade === "F" ? "escaping" : "nervous";

  // A live quote for the exact amount asked about (from a wallet, loan or LP link), so the plan matches it.
  let exact: { sizeUsd: number; loss: number } | null = null;
  if (sell > 0 && t.priceUsd > 0) {
    const d = Math.min(t.decimals, 12);
    const raw = BigInt(Math.floor((sell / t.priceUsd) * 10 ** d)) * 10n ** BigInt(Math.max(0, t.decimals - d));
    const q = raw > 0n ? await quoteSellToUsdc(t.address, raw.toString()) : null;
    if (q?.ok) exact = { sizeUsd: sell, loss: Math.max(0, 1 - q.outUsd / sell) };
    else if (q?.reason === "no-route") exact = { sizeUsd: sell, loss: 1 };
  }

  return (
    <div>
      {/* Header */}
      <section className="grid items-center gap-8 md:grid-cols-[1fr_auto]">
        <div>
          <div className="flex items-center gap-3">
            {t.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.image} alt="" width={44} height={44} className="rounded-full border border-edge bg-panel" />
            )}
            <div>
              <h1 className="page-title font-display">{t.symbol}</h1>
              <p className="text-sm text-muted">
                {t.name},{" "}
                <a href={`https://www.geckoterminal.com/solana/tokens/${t.address}`} target="_blank" rel="noreferrer" className="num underline underline-offset-2 hover:text-ink">
                  {short(t.address)}
                </a>
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-5">
            <div className={`rank-glow flex size-24 items-center justify-center rounded-2xl border border-edge font-display text-6xl font-black ${GRADE_STYLE[t.grade]}`} aria-label={`Exit grade ${t.grade}`}>
              {t.grade}
            </div>
            <div>
              <p className="font-display text-2xl font-black">{GRADE_WORDS[t.grade]}</p>
              <p className="text-muted">Exit score {t.score}/100</p>
              <a
                href={`https://dial.to/?action=solana-action:${encodeURIComponent(`https://exit-value-seven.vercel.app/api/actions/exit/${t.address}`)}`}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-block text-sm font-bold text-exit-deep underline"
              >
                Share as a Blink
              </a>
            </div>
          </div>
          <dl className="mt-6 grid max-w-xl grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
            <Fact k="Price" v={t.priceUsd < 0.01 ? `$${t.priceUsd.toPrecision(3)}` : usd(t.priceUsd)} />
            <Fact k="Market cap" v={usd(t.mcapUsd)} />
            <Fact k="Pool liquidity" v={usd(t.reserveUsd)} />
            <Fact k="Liquidity vs cap" v={pct(t.liquidityRatio)} />
          </dl>
        </div>
        <Skip mood={mood} size={230} className={mood === "escaping" ? "wiggle" : ""} />
      </section>

      {/* Ladder */}
      <section className="mt-12">
        <div className="flex flex-wrap items-end gap-3"><h2 className="section-title font-display">Can I sell?</h2><Sources items={[SRC.jupiter, SRC.token]} /></div>
        <p className="section-sub">
          Live Jupiter quotes for selling bigger and bigger amounts into USDC.
          {t.breakUsd ? ` The price breaks (more than 10% lost) at a ${usd(t.breakUsd)} sale.` : " No tested size lost more than 10%."}
        </p>
        <div className="mt-5 space-y-2">
          {t.ladder.map((s) => {
            const loss = s.loss ?? 0;
            const tone = loss > 0.5 ? "bg-alarm" : loss > 0.1 ? "bg-caution" : "bg-exit";
            return (
              <div key={s.sizeUsd} className="grid grid-cols-[7.5rem_1fr_9.5rem] items-center gap-4 whitespace-nowrap sm:grid-cols-[9.5rem_1fr_14rem]">
                <span className="num font-extrabold">Sell ${s.sizeUsd.toLocaleString("en-US")}</span>
                <div className="h-6 overflow-hidden rounded-md border border-edge bg-panel" role="img" aria-label={`Keeps ${pct(1 - loss, 0)}`}>
                  <div className={`h-full ${tone}`} style={{ width: `${Math.max(1, (1 - loss) * 100)}%` }} />
                </div>
                <span className="num text-right">
                  {loss >= 1 ? (
                    <span className="font-bold text-trapped">No route</span>
                  ) : (
                    <>
                      get <span className="font-bold">{usd(s.outUsd ?? 0)}</span>{" "}
                      <span className={`font-bold ${loss > 0.5 ? "text-trapped" : loss > 0.1 ? "text-thin" : "text-liquid"}`}>−{pct(loss)}</span>
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-muted">Sells cleanly (under 2% price impact) up to about {usd(t.clean2pct)}.</p>
      </section>

      {/* Exit plan */}
      <section id="exit-plan" className="mt-12 scroll-mt-6 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h2 className="section-title font-display">Exit plan</h2>
          <p className="section-sub">
            How to leave without crashing the price: sell in chunks the pools can absorb, at a pace set by how much
            buyers bring to {t.symbol} each day.
          </p>
          <div className="mt-4">
            <ExitPlanner
              mint={t.address}
              symbol={t.symbol}
              depthUsd={t.depthUsd}
              buyUsd24h={t.flow?.buyUsd24h ?? 0}
              token2022={t.token2022}
              initialUsd={sell > 0 ? Math.round(sell) : undefined}
              quotes={[
                ...t.ladder.filter((s) => s.route[0] !== "model" && s.loss != null).map((s) => ({ sizeUsd: s.sizeUsd, loss: s.loss! })),
                ...(exact ? [exact] : []),
              ]}
            />
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-end gap-3"><h2 className="section-title font-display">Who&apos;s heading for the exit</h2><Sources items={[SRC.pools, SRC.trades, SRC.holders]} /></div>
          {t.flow ? (
            <>
              <p className="mt-1 text-muted">
                Last 24h across the top pools: <span className="num font-bold text-liquid">{usd(t.flow.buyUsd24h)}</span> bought,{" "}
                <span className="num font-bold text-trapped">{usd(t.flow.sellUsd24h)}</span> sold.{" "}
                {t.flow.sellUsd24h > t.flow.buyUsd24h ? "More is leaving than arriving." : "More is arriving than leaving."}
              </p>
              <div className="mt-3 h-3 overflow-hidden rounded-full border border-edge bg-alarm" role="img" aria-label="Buy share of 24h volume">
                <div className="h-full bg-exit" style={{ width: `${(t.flow.buyUsd24h / Math.max(1, t.flow.buyUsd24h + t.flow.sellUsd24h)) * 100}%` }} />
              </div>
              {t.flow.holdersSelling.length > 0 && (
                <p className="mt-4 rounded-lg border border-edge bg-caution px-3 py-2 font-bold text-[#1a1203]">
                  Top holders selling today:{" "}
                  {t.flow.holdersSelling.slice(0, 4).map((h) => `#${h.rank} (${usd(h.usd)})`).join(", ")}
                </p>
              )}
              <h3 className="sub-title mt-6">Biggest sells in the main pool</h3>
              <ul className="mt-2 divide-y divide-line">
                {t.flow.bigSells.length === 0 && <li className="py-2 text-sm text-muted">No sells over $100 in the last 24h.</li>}
                {t.flow.bigSells.map((x, i) => (
                  <li key={`${x.address}-${i}`} className="flex items-center justify-between py-2 text-sm">
                    <Link href={`/wallet/${x.address}`} className="num font-semibold hover:text-exit-deep">
                      {x.holderRank ? `Holder #${x.holderRank}` : short(x.address)}
                    </Link>
                    <span className="num">
                      <span className="font-bold text-trapped">{usd(x.usd)}</span>{" "}
                      <span className="text-muted">{new Date(x.at).toUTCString().slice(17, 22)} UTC</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-1 text-muted">No trade data for this token&apos;s pools right now.</p>
          )}
        </div>
      </section>

      {/* On-chain exit price */}
      <section className="mt-12 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h2 className="section-title font-display">Exit price oracle</h2>
          <p className="section-sub">
            Lending protocols value collateral at the last trade price, which a large liquidation can never get. This
            publishes what {t.symbol} actually fetches at each sale size to Solana, so programs can lend against the exit
            price instead.
          </p>
          <div className="mt-4">
            <Suspense fallback={<p className="text-muted">Reading the oracle account…</p>}>
              <OracleBox mint={t.address} symbol={t.symbol} />
            </Suspense>
          </div>
        </div>
        <div>
          <h3 className="sub-title">Read it from your program</h3>
          <pre className="mt-2 overflow-x-auto rounded-xl border border-edge bg-[#06080c] p-4 font-mono text-[13px] leading-relaxed text-[#cfeedd]">{`// Cargo.toml: exit_value = { features = ["cpi"] }
use exit_value::ExitPrice;

#[account(
  seeds = [b"exit", mint.key().as_ref()],
  bump, seeds::program = exit_value::ID
)]
pub exit_price: Account<'info, ExitPrice>,

// Value collateral at what a liquidation would fetch
let px = exit_price.exit_price_e12(position_usd);
require!(!exit_price.is_stale(now, 600), Stale);`}</pre>
          <p className="mt-2 text-sm text-muted">
            The slippage curve comes from live Jupiter quotes; liquidity, price and safety flags from CoinGecko onchain data.
            Devnet.
          </p>
        </div>
      </section>

      {/* Checks */}
      <section className="mt-12 grid gap-10 lg:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-end gap-3"><h2 className="section-title font-display">Exit safety checks</h2><Sources items={[SRC.tokenInfo, SRC.pools]} /></div>
          <ul className="mt-4 space-y-2">
            {t.checks.map((c) => (
              <li key={c.label} className="flex gap-3 rounded-lg border border-line bg-panel p-3">
                <span className={`flex size-7 shrink-0 items-center justify-center rounded-md text-sm font-black ${SEV[c.severity].cls}`} aria-hidden="true">
                  {SEV[c.severity].mark}
                </span>
                <div>
                  <p className="font-bold">{c.label}</p>
                  <p className="text-sm text-muted">{c.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="flex flex-wrap items-end gap-3"><h2 className="section-title font-display">Waiting at the exit</h2><Sources items={[SRC.traders, SRC.reserves]} /></div>
          <p className="section-sub">
            {t.overhang.count > 0
              ? `${t.overhang.count} of the top traders still hold ${usd(t.overhang.balanceUsd)} and sit on ${usd(t.overhang.unrealizedUsd)} of paper profit. That's ${t.overhang.vsLiquidity.toFixed(1)}× the pool's liquidity.`
              : "None of the top traders are sitting on paper profits right now."}
          </p>
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="border-b-2 border-edge text-left text-muted">
                <th className="py-2 font-semibold">Holder</th>
                <th className="py-2 text-right font-semibold">Share</th>
                <th className="py-2 text-right font-semibold">Value</th>
                <th className="py-2 text-right font-semibold">vs. liquidity</th>
              </tr>
            </thead>
            <tbody>
              {t.holders.map((h) => {
                const v = Number(h.value ?? 0);
                return (
                  <tr key={h.address} className="border-b border-line">
                    <td className="py-2">
                      <Link href={`/wallet/${h.address}`} className="num font-semibold hover:text-exit-deep">
                        #{h.rank} {h.label ?? short(h.address)}
                      </Link>
                    </td>
                    <td className="num py-2 text-right">{Number(h.percentage).toFixed(2)}%</td>
                    <td className="num py-2 text-right">{usd(v)}</td>
                    <td className={`num py-2 text-right ${t.reserveUsd > 0 && v > t.reserveUsd ? "font-bold text-trapped" : "text-muted"}`}>
                      {t.reserveUsd > 0 ? `${(v / t.reserveUsd).toFixed(1)}×` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-muted">Click a holder to see their whole wallet&apos;s exit value.</p>
        </div>
      </section>

      {/* Pools */}
      {t.pools.length > 0 && (
        <section className="mt-12">
          <h2 className="section-title font-display">Where the exits are</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b-2 border-edge text-left text-muted">
                  <th className="py-2 font-semibold">Pool</th>
                  <th className="py-2 font-semibold">DEX</th>
                  <th className="py-2 text-right font-semibold">Liquidity</th>
                  <th className="py-2 text-right font-semibold">Locked</th>
                  <th className="py-2 text-right font-semibold">Last hour</th>
                </tr>
              </thead>
              <tbody>
                {t.pools.map((p) => (
                  <tr key={p.address} className="border-b border-line">
                    <td className="py-2 font-semibold">
                      <a href={`https://www.geckoterminal.com/solana/pools/${p.address}`} target="_blank" rel="noreferrer" className="hover:text-exit-deep">
                        {p.name}
                      </a>
                    </td>
                    <td className="py-2 text-muted">{p.dex}</td>
                    <td className="num py-2 text-right">{usd(p.reserveUsd)}</td>
                    <td className="num py-2 text-right">{p.lockedPct == null ? "unknown" : `${p.lockedPct.toFixed(0)}%`}</td>
                    <td className="num py-2 text-right text-muted">
                      {p.h1.buyers} buyers, {p.h1.sellers} sellers
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{k}</dt>
      <dd className="num text-lg font-extrabold">{v}</dd>
    </div>
  );
}

async function OracleBox({ mint, symbol }: { mint: string; symbol: string }) {
  const e = await readExitPrice(mint).catch(() => null);
  return <OnchainExitPrice mint={mint} symbol={symbol} initial={e} pda={pda.exitPrice(new PublicKey(mint)).toBase58()} />;
}
