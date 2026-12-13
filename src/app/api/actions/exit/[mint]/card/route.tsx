import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { maxSellWithin } from "@/lib/exit";
import { pct, usd } from "@/lib/format";
import { isSolanaAddress } from "@/lib/report";
import { loadTokenReport } from "@/lib/token";

const fontDir = join(process.cwd(), "node_modules/@fontsource/overpass/files");
const fonts = Promise.all([
  readFile(join(fontDir, "overpass-latin-400-normal.woff")),
  readFile(join(fontDir, "overpass-latin-900-normal.woff")),
]);

const C = { bg: "#E8EAE4", panel: "#F5F6F2", ink: "#0F2A1F", muted: "#56665D", exit: "#00A35C", caution: "#F2B705", alarm: "#D62F2F" };
const GRADE_BG: Record<string, string> = { A: C.exit, B: "#007A45", C: C.caution, D: "#E07B00", F: C.alarm };
const WORDS: Record<string, string> = { A: "Wide-open exit", B: "Clear exit", C: "Narrow exit", D: "Hard to get out", F: "Trap" };

/** Square exit-grade card used as the Blink image. */
export async function GET(_req: Request, ctx: RouteContext<"/api/actions/exit/[mint]/card">) {
  const { mint } = await ctx.params;
  const t = isSolanaAddress(mint) ? await loadTokenReport(mint).catch(() => null) : null;
  const [regular, black] = await fonts;
  const grade = t?.grade ?? "?";
  const tenK = t?.ladder.find((s) => s.sizeUsd === 10_000);
  const chunk = t ? maxSellWithin(t.depthUsd) : 0;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, fontFamily: "Overpass", color: C.ink }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: C.exit, color: "#fff", padding: "28px 44px", borderBottom: `8px solid ${C.ink}` }}>
          <div style={{ fontSize: 44, fontWeight: 900, letterSpacing: 2 }}>EXIT VALUE</div>
          <div style={{ display: "flex", height: 14, width: 150, background: "linear-gradient(90deg,#9945FF,#14F195)", borderRadius: 7 }} />
        </div>
        <div style={{ display: "flex", flex: 1, padding: "40px 44px", gap: 36, alignItems: "center" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 260,
              height: 260,
              borderRadius: 28,
              border: `8px solid ${C.ink}`,
              background: GRADE_BG[grade] ?? C.muted,
              color: grade === "C" ? C.ink : "#fff",
              fontSize: 200,
              fontWeight: 900,
              lineHeight: 1,
              paddingTop: 30,
            }}
          >
            {grade}
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontSize: 60, fontWeight: 900, lineHeight: 1 }}>{t?.symbol ?? "Unknown token"}</div>
            <div style={{ fontSize: 34, marginTop: 12, color: C.muted }}>{t ? WORDS[grade] : "No data"}</div>
            {t && <div style={{ fontSize: 34, marginTop: 6, color: C.muted }}>{`Exit score ${t.score}/100`}</div>}
          </div>
        </div>
        {t && (
          <div style={{ display: "flex", gap: 20, padding: "0 44px 30px" }}>
            {[
              ["Selling $10K costs", tenK?.loss != null ? pct(tenK.loss) : "no route"],
              ["Safe chunk (<2%)", usd(chunk)],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", flexDirection: "column", flex: 1, background: C.panel, border: `4px solid ${C.ink}`, borderRadius: 18, padding: "18px 24px" }}>
                <div style={{ fontSize: 28, color: C.muted }}>{k}</div>
                <div style={{ fontSize: 56, fontWeight: 900 }}>{v}</div>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: "flex", padding: "0 44px 30px", fontSize: 24, color: C.muted }}>Data by CoinGecko API</div>
      </div>
    ),
    {
      width: 800,
      height: 800,
      fonts: [
        { name: "Overpass", data: regular, weight: 400 },
        { name: "Overpass", data: black, weight: 900 },
      ],
      headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300" },
    },
  );
}
