import Link from "next/link";
import { getTrendingSolanaPools } from "@/lib/coingecko";
import { exitValue, STABLES } from "@/lib/exit";
import { pct, usd } from "@/lib/format";
import { WSOL } from "@/lib/jupiter";

/** Trending Solana tokens ranked by how hard it is to get out. */
export async function TrapRadar() {
  const pools = await getTrendingSolanaPools().catch(() => []);
  const seen = new Set<string>();
  const rows = pools
    .filter((p) => p.token !== WSOL && !STABLES.has(p.token) && p.fdvUsd > 0 && p.reserveUsd > 0)
    .filter((p) => (seen.has(p.token) ? false : (seen.add(p.token), true)))
    .map((p) => {
      const ratio = p.reserveUsd / p.fdvUsd;
      const loss10k = 1 - exitValue(10_000, p.reserveUsd) / 10_000;
      const status = ratio < 0.02 || loss10k > 0.25 ? "trap" : ratio < 0.06 || loss10k > 0.08 ? "narrow" : "open";
      return { ...p, ratio, loss10k, status };
    })
    .sort((a, b) => a.ratio - b.ratio)
    .slice(0, 10);

  if (rows.length === 0) return <p className="text-sm text-muted">The radar is offline for a moment. Try again in a minute.</p>;

  const STATUS = {
    trap: { text: "Trap", cls: "bg-alarm text-white" },
    narrow: { text: "Narrow", cls: "bg-caution text-ink" },
    open: { text: "Open", cls: "bg-exit text-white" },
  } as const;

  return (
    <div className="overflow-x-auto rounded-xl border-2 border-ink bg-ink text-panel">
      <table className="w-full min-w-[720px] text-[15px]">
        <thead>
          <tr className="border-b border-white/15 text-left text-sm text-white/60">
            <th className="px-4 py-3 font-semibold">Token</th>
            <th className="px-4 py-3 text-right font-semibold">Market cap</th>
            <th className="px-4 py-3 text-right font-semibold">Pool liquidity</th>
            <th className="px-4 py-3 text-right font-semibold" title="Pool liquidity as a share of market cap">Liquidity covers</th>
            <th className="px-4 py-3 text-right font-semibold" title="What a $10,000 sale loses to price impact">A $10K sale loses</th>
            <th className="px-4 py-3 text-right font-semibold">Exit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.token} className="border-b border-white/10 last:border-0">
              <td className="px-4 py-3">
                <Link href={`/token/${r.token}`} className="flex items-center gap-2.5 font-extrabold hover:text-sol-green">
                  {r.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.image} alt="" width={22} height={22} className="rounded-full bg-white/10" />
                  ) : (
                    <span className="inline-block size-[22px] rounded-full bg-white/10" />
                  )}
                  {r.symbol}
                </Link>
              </td>
              <td className="num px-4 py-3 text-right">{usd(r.fdvUsd)}</td>
              <td className="num px-4 py-3 text-right text-white/70">{usd(r.reserveUsd)}</td>
              <td className="num px-4 py-3 text-right">{pct(r.ratio)}</td>
              <td className="num px-4 py-3 text-right">{pct(r.loss10k)}</td>
              <td className="px-4 py-3 text-right">
                <span className={`inline-block min-w-16 rounded px-2 py-0.5 text-center text-sm font-extrabold ${STATUS[r.status as keyof typeof STATUS].cls}`}>
                  {STATUS[r.status as keyof typeof STATUS].text}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
