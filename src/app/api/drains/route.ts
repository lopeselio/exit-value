import { scanDrains } from "@/lib/drains";

/** Pools having liquidity pulled right now, for the landing page's drain alerts. Same hourly scan as /drains. */
export async function GET() {
  try {
    const s = await scanDrains();
    return Response.json({
      scannedAt: s.scannedAt,
      drains: s.drains
        .filter((d) => d.status === "draining")
        .slice(0, 20)
        .map((d) => ({ pool: d.pool, name: d.name, pulledPct: Math.min(d.pulledPct, 1), pulledUsd: d.pulledUsd, reserveUsd: d.reserveUsd })),
    });
  } catch {
    return Response.json({ error: "upstream" }, { status: 502 });
  }
}
