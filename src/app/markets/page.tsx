import type { Metadata } from "next";
import { after, connection } from "next/server";
import { Suspense } from "react";
import { MarketCard, type MarketView } from "@/components/market-card";
import { OpenMarket } from "@/components/open-market";
import { getPoolSnapshot, getTrendingSolanaPools } from "@/lib/coingecko";
import { pct, usd } from "@/lib/format";
import { resolveDue } from "@/lib/onchain/markets";
import { explorer, listMarkets, PROGRAM_ID } from "@/lib/onchain/program";

export const metadata: Metadata = { title: "Drain markets: Exit Value" };

export default function MarketsPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="font-display text-4xl font-black tracking-tight">Drain markets</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        Will this pool lose a quarter of its liquidity by tomorrow? Back drain or hold with SOL. Markets open at the pool&apos;s
        CoinGecko liquidity and settle against it: drain wins the moment the pool falls below the line, hold wins if it&apos;s
        still above at the deadline. Winners split the losing side.
      </p>
      <p className="mt-3 max-w-2xl rounded-lg border-2 border-ink bg-caution/30 px-3 py-2 text-sm">
        Runs on Solana devnet with free test SOL. Switch your wallet to devnet and get SOL from{" "}
        <a className="font-bold underline" href="https://faucet.solana.com" target="_blank" rel="noreferrer">faucet.solana.com</a>.{" "}
        <a className="font-bold underline" href={explorer("address", PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">Program</a>
      </p>

      <Suspense fallback={<p className="mt-10 text-muted">Reading markets from Solana…</p>}>
        <Markets />
      </Suspense>

      <section className="mt-14">
        <h2 className="font-display text-2xl font-black tracking-tight">Open a market</h2>
        <p className="mt-1 max-w-2xl text-muted">Trending Solana pools right now. Thin pools relative to market cap are the ones that drain.</p>
        <Suspense fallback={<p className="mt-4 text-muted">Loading trending pools…</p>}>
          <OpenList />
        </Suspense>
      </section>
      <p className="mt-10 text-sm text-muted">Data by CoinGecko API</p>
    </div>
  );
}

/** Request time, read after connection() so it never runs at prerender. */
const requestTimeSec = () => Math.floor(Date.now() / 1000);

async function Markets() {
  await connection();
  const markets = await listMarkets().catch(() => null);
  if (!markets) return <p className="mt-10 font-bold text-trapped">Couldn&apos;t reach Solana devnet. Try again in a moment.</p>;
  // Settle anything that's due after the page is sent, from fresh CoinGecko liquidity.
  if (markets.some((m) => m.outcome === "open")) after(() => resolveDue(markets).catch(() => undefined));

  const nowSec = requestTimeSec();
  const views: MarketView[] = await Promise.all(
    markets.map(async (m) => {
      const snap = await getPoolSnapshot(m.pool).catch(() => null);
      return { ...m, nowSec, poolName: snap?.name ?? `${m.pool.slice(0, 4)}…`, liveLiquidityUsd: snap?.reserveUsd ?? null };
    }),
  );
  const open = views.filter((m) => m.outcome === "open");
  const settled = views.filter((m) => m.outcome !== "open");

  return (
    <>
      <section className="mt-10">
        <h2 className="font-display text-2xl font-black tracking-tight">Open</h2>
        {open.length === 0 ? (
          <p className="mt-2 text-muted">No open markets. Open one on a trending pool below.</p>
        ) : (
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            {open.map((m) => (
              <div key={m.id} id={`market-${m.id}`} className="scroll-mt-6">
                <MarketCard m={m} />
              </div>
            ))}
          </div>
        )}
      </section>
      {settled.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-2xl font-black tracking-tight">Settled</h2>
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            {settled.map((m) => (
              <div key={m.id} id={`market-${m.id}`}>
                <MarketCard m={m} />
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

async function OpenList() {
  const pools = (await getTrendingSolanaPools().catch(() => [])).filter((p) => p.reserveUsd >= 1_000).slice(0, 8);
  if (pools.length === 0) return <p className="mt-4 text-muted">Trending pools are unavailable right now.</p>;
  return (
    <ul className="mt-4 divide-y divide-line rounded-xl border-2 border-ink bg-panel">
      {pools.map((p) => (
        <li key={p.pool} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <a href={`/token/${p.token}`} className="font-bold hover:text-exit-deep">{p.name}</a>
            <p className="num text-sm text-muted">
              {usd(p.reserveUsd)} liquidity{p.fdvUsd > 0 ? `, ${pct(p.reserveUsd / p.fdvUsd)} of market cap` : ""}
            </p>
          </div>
          <OpenMarket pool={p.pool} />
        </li>
      ))}
    </ul>
  );
}
