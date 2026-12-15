import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Sources, SRC } from "@/components/sources";
import { pct, usd } from "@/lib/format";
import { loadStockExits, type StockExit } from "@/lib/stocks";
import { unavailable } from "@/lib/coingecko";

export const metadata: Metadata = { title: "Tokenized stocks: can you sell them on Solana? Exit Value" };

export default function StocksPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="flex flex-wrap items-end gap-3"><h1 className="page-title font-display">Tokenized stocks on Solana</h1><Sources items={[SRC.stocks, SRC.platforms, SRC.reserves, SRC.jupiter]} /></div>
      <p className="page-sub">
        Tokens like TSLAx and NVDAx follow the price of real shares. Selling them on Solana is a different story: you sell into
        whatever the pools hold, and the pools are often far smaller than the market cap suggests.
      </p>
      <Suspense fallback={<p className="mt-10 text-muted">Pricing tokenized stocks with live sell quotes…</p>}>
        <Table />
      </Suspense>
      <p className="mt-8 max-w-3xl text-sm text-muted">
        On-chain exit only: liquidity across each token&apos;s Solana pools and live Jupiter quotes for selling into USDC.
        Issuers can also redeem tokens for verified holders off-chain. Market data and Solana addresses by CoinGecko API.
      </p>
    </div>
  );
}

const lossTone = (l: number | null) => (l == null ? "text-muted" : l < 0.05 ? "text-liquid" : l < 0.5 ? "text-thin" : "text-trapped");
const loss = (l: number | null) => (l == null ? "—" : l >= 0.999 ? "No route" : `−${pct(l)}`);

async function Table() {
  const rows = await loadStockExits().catch(() => null);
  if (!rows || rows.length === 0) return <p className="mt-10 font-bold text-trapped">{unavailable("Tokenized stock data couldn't load.")}</p>;

  const cap = rows.reduce((s, r) => s + r.marketCapUsd, 0);
  const liq = rows.reduce((s, r) => s + r.liquidityUsd, 0);
  const worst = [...rows].sort((a, b) => a.liquidityUsd / a.marketCapUsd - b.liquidityUsd / b.marketCapUsd)[0];

  return (
    <>
      <dl className="mt-8 grid gap-4 sm:grid-cols-3">
        <Stat k="Market cap of these stocks" v={usd(cap)} />
        <Stat k="Liquidity in their Solana pools" v={usd(liq)} tone="text-trapped" />
        <Stat k="Liquidity per $100 of market cap" v={usd((liq / cap) * 100)} />
      </dl>
      <p className="mt-4 max-w-3xl">
        Thinnest exit: <span className="font-bold">{worst.symbol}</span>. {usd(worst.marketCapUsd)} of market cap, {usd(worst.liquidityUsd)} in its
        Solana pools.
      </p>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b-2 border-edge text-left">
              <th className="py-2 pr-3 font-bold">Stock</th>
              <th className="py-2 pr-3 text-right font-bold">Price</th>
              <th className="py-2 pr-3 text-right font-bold">Market cap</th>
              <th className="py-2 pr-3 text-right font-bold">Solana liquidity</th>
              <th className="py-2 pr-3 text-right font-bold">Sells cleanly up to</th>
              <th className="py-2 pr-3 text-right font-bold">Sell $10K</th>
              <th className="py-2 text-right font-bold">Sell $100K</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Row key={r.mint} r={r} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Row({ r }: { r: StockExit }) {
  return (
    <tr className="border-b border-line/70">
      <td className="py-2.5 pr-3">
        <Link href={`/token/${r.mint}`} className="flex items-center gap-2.5 hover:text-exit-deep">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={r.image} alt="" width={24} height={24} className="rounded-full" />
          <span className="font-extrabold">{r.symbol}</span>
          <span className="text-muted">{r.name.replace(/ xStocks?$/i, "")}</span>
        </Link>
      </td>
      <td className="num py-2.5 pr-3 text-right">{usd(r.priceUsd)}</td>
      <td className="num py-2.5 pr-3 text-right">{usd(r.marketCapUsd)}</td>
      <td className="num py-2.5 pr-3 text-right font-bold">{usd(r.liquidityUsd)}</td>
      <td className="num py-2.5 pr-3 text-right">{usd(r.cleanChunkUsd)}</td>
      <td className={`num py-2.5 pr-3 text-right font-bold ${lossTone(r.loss10k)}`}>{loss(r.loss10k)}</td>
      <td className={`num py-2.5 text-right font-bold ${lossTone(r.loss100k)}`}>{loss(r.loss100k)}</td>
    </tr>
  );
}

function Stat({ k, v, tone = "" }: { k: string; v: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-edge bg-panel p-4">
      <dt className="text-sm text-muted">{k}</dt>
      <dd className={`num mt-1 text-2xl font-black ${tone}`}>{v}</dd>
    </div>
  );
}
