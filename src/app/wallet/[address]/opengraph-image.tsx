import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { walletGrade } from "@/lib/exit";
import { pct, short, usd } from "@/lib/format";
import { isSolanaAddress, loadReport } from "@/lib/report";

export const alt = "Exit Value: what this Solana wallet is worth on the way out";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const fontDir = join(process.cwd(), "node_modules/@fontsource/overpass/files");
const fonts = Promise.all([
  readFile(join(fontDir, "overpass-latin-400-normal.woff")),
  readFile(join(fontDir, "overpass-latin-900-normal.woff")),
]);

const C = { bg: "#E8EAE4", panel: "#F5F6F2", ink: "#0F2A1F", muted: "#56665D", exit: "#00A35C", caution: "#F2B705", alarm: "#D62F2F" };
const GRADE_BG: Record<string, string> = { A: C.exit, B: "#007A45", C: C.caution, D: "#E07B00", F: C.alarm };

function Runner() {
  return (
    <svg viewBox="0 0 120 80" width="150" height="100">
      <path d="M84 74 V8 H112 V74" fill="none" stroke="#fff" strokeWidth="7" />
      <circle cx="70" cy="22" r="8.5" fill="#fff" />
      <path d="M44 44 L64 28" stroke="#fff" strokeWidth="13" strokeLinecap="round" />
      <path d="M62 31 L76 38 L82 46" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M58 33 L56 18 L50 12" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M46 44 L52 58 L62 62" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M42 46 L32 56 L30 68" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M30 46 C 20 50, 14 58, 4 60" stroke="#fff" strokeWidth="6.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  let mark = 0, exit = 0, haircut = 0;
  if (isSolanaAddress(address)) {
    try {
      const r = await loadReport(address);
      mark = r.markTotal;
      exit = r.exitTotal;
      haircut = r.haircut;
    } catch {
      /* generic card */
    }
  }
  const grade = walletGrade(haircut);
  const [regular, black] = await fonts;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, color: C.ink, fontFamily: "Overpass" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: C.exit, padding: "22px 56px", borderBottom: `8px solid ${C.ink}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <Runner />
            <div style={{ display: "flex", fontSize: 76, fontWeight: 900, color: "#fff", letterSpacing: -2 }}>EXIT VALUE</div>
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#fff" }}>{short(address)} on Solana</div>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", padding: "0 56px", gap: 48 }}>
          <div
            style={{
              display: "flex", alignItems: "center", justifyContent: "center", width: 200, height: 200, borderRadius: 28,
              border: `6px solid ${C.ink}`, background: GRADE_BG[grade], color: grade === "C" ? C.ink : "#fff", fontSize: 150, fontWeight: 900,
            }}
          >
            {grade}
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 34, color: C.muted }}>My wallet says {usd(mark)}</div>
            <div style={{ display: "flex", fontSize: 30, color: C.muted, marginTop: 14 }}>If I actually sold:</div>
            <div style={{ display: "flex", fontSize: 120, fontWeight: 900, lineHeight: 1 }}>{usd(exit)}</div>
            <div style={{ display: "flex", fontSize: 34, marginTop: 12, color: haircut >= 0.5 ? C.alarm : haircut >= 0.05 ? "#A86F00" : "#007A45" }}>
              −{pct(haircut)} lost on the way out
            </div>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "18px 56px", fontSize: 24, color: C.muted, borderTop: `2px solid #C3C9BD` }}>
          <span>What&apos;s your wallet worth on the way out?</span>
          <span>Data by CoinGecko API</span>
        </div>
        <div style={{ display: "flex", height: 12, background: "linear-gradient(90deg, #9945FF, #4F8DF7, #14F195)" }} />
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Overpass", data: regular, weight: 400, style: "normal" },
        { name: "Overpass", data: black, weight: 900, style: "normal" },
      ],
    },
  );
}
