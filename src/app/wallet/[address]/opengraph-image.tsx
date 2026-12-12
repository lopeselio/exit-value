import { ImageResponse } from "next/og";
import { pct, short, usd } from "@/lib/format";
import { isSolanaAddress, loadReport } from "@/lib/report";

export const alt = "Exit Value: what this Solana wallet is really worth";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const C = { bg: "#0B0A12", ink: "#F2EFFA", muted: "#9A94B2", purple: "#9945FF", green: "#14F195", thin: "#F7C948", trapped: "#FF5D73", line: "#2A2640" };

function Mascot({ escaping }: { escaping: boolean }) {
  return (
    <svg width="330" height="195" viewBox="0 0 220 130">
      <defs>
        <linearGradient id="b" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <path
        d="M74 72 C 52 70, 34 78, 22 92 C 14 101, 8 104, 2 103 C 10 98, 16 90, 28 80 C 40 70, 56 64, 76 63 Z"
        fill="#B98BFF"
        transform={escaping ? "translate(-14 14) rotate(-12 60 84)" : undefined}
      />
      <ellipse cx="92" cy="86" rx="7" ry="11" fill="#7B4FE0" />
      <ellipse cx="136" cy="86" rx="7" ry="11" fill="#7B4FE0" />
      <ellipse cx="114" cy="70" rx="44" ry="19" fill="url(#b)" />
      <ellipse cx="100" cy="88" rx="7" ry="12" fill="#A46BFF" />
      <ellipse cx="144" cy="88" rx="7" ry="12" fill="#A46BFF" />
      <ellipse cx="168" cy="60" rx="27" ry="20" fill="#14F195" />
      <circle cx="172" cy="52" r="9" fill="#fff" />
      <circle cx={escaping ? 177 : 174} cy="52" r="4" fill="#0B0A12" />
      {escaping ? <ellipse cx="186" cy="67" rx="4" ry="5" fill="#0B0A12" /> : <path d="M178 66 q8 6 14 -1" stroke="#0B0A12" strokeWidth="2.5" fill="none" />}
    </svg>
  );
}

export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  let mark = 0, exit = 0, haircut = 0, trapped = 0;
  if (isSolanaAddress(address)) {
    try {
      const r = await loadReport(address);
      mark = r.markTotal;
      exit = r.exitTotal;
      haircut = r.haircut;
      trapped = r.positions.filter((p) => p.tier === "trapped").length;
    } catch {
      /* render a generic card */
    }
  }
  const tone = haircut >= 0.5 ? C.trapped : haircut >= 0.05 ? C.thin : C.green;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.bg, color: C.ink, padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 800 }}>
            Exit&nbsp;<span style={{ color: C.green }}>Value</span>
          </div>
          <div style={{ display: "flex", fontSize: 24, color: C.muted }}>{short(address)} · Solana</div>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 28, color: C.muted }}>Wallet says</div>
            <div style={{ display: "flex", fontSize: 64, fontWeight: 700, color: C.muted, textDecoration: "line-through" }}>{usd(mark)}</div>
            <div style={{ display: "flex", fontSize: 28, color: C.muted, marginTop: 18 }}>If I actually sold</div>
            <div style={{ display: "flex", fontSize: 104, fontWeight: 800 }}>{usd(exit)}</div>
            <div style={{ display: "flex", fontSize: 34, color: tone, marginTop: 8 }}>
              −{pct(haircut)} liquidity haircut{trapped ? ` · ${trapped} trapped bag${trapped > 1 ? "s" : ""}` : ""}
            </div>
          </div>
          <Mascot escaping={haircut >= 0.5} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `2px solid ${C.line}`, paddingTop: 22, fontSize: 22, color: C.muted }}>
          <span>What&apos;s your wallet really worth?</span>
          <span>Data by CoinGecko API</span>
        </div>
      </div>
    ),
    size,
  );
}
