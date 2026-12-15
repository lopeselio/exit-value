import "server-only";
import { cacheLife } from "next/cache";
import { lpPosition, mapLimit, type LpPosition } from "@/lib/legs";

const DLMM = "https://dlmm.datapi.meteora.ag";
const DAMM = "https://damm-v2.datapi.meteora.ag";
const HEADERS = { accept: "application/json", "user-agent": "exit-value" }; // Cloudflare rejects requests with no user agent

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`Meteora API ${res.status}`);
  return (await res.json()) as T;
}

interface Amt { amount: string; usd?: string }
interface DlmmPool { poolAddress: string; tokenXMint: string; tokenYMint: string; tokenX: string; tokenY: string; balances: string }
interface DlmmPosition {
  positionAddress: string;
  isOutOfRange: boolean;
  unrealizedPnl: { balanceTokenX: Amt; balanceTokenY: Amt; unclaimedFeeTokenX?: Amt; unclaimedFeeTokenY?: Amt };
}

/** Meteora DLMM: open positions per pool, with the tokens inside each position. */
async function dlmm(wallet: string): Promise<LpPosition[]> {
  "use cache";
  cacheLife("minutes");
  const port = await get<{ pools: DlmmPool[] }>(`${DLMM}/portfolio/open?user=${wallet}&page_size=50`);
  const pools = port.pools.filter((p) => Number(p.balances) >= 1).sort((a, b) => Number(b.balances) - Number(a.balances)).slice(0, 8);
  const perPool = await mapLimit(pools, 3, async (pool) => {
    const r = await get<{ tokenXPrice: string; tokenYPrice: string; positions: DlmmPosition[] }>(
      `${DLMM}/positions/${pool.poolAddress}/pnl?user=${wallet}&status=open&page_size=100`,
    );
    const px = Number(r.tokenXPrice) || 0, py = Number(r.tokenYPrice) || 0;
    return mapLimit(r.positions, 3, (p) => {
      const u = p.unrealizedPnl;
      return lpPosition({
        protocol: "Meteora DLMM",
        id: p.positionAddress,
        pool: pool.poolAddress,
        inRange: !p.isOutOfRange,
        feesUsd: Number(u.unclaimedFeeTokenX?.amount ?? 0) * px + Number(u.unclaimedFeeTokenY?.amount ?? 0) * py,
        lockedPct: 0,
        tokens: [
          { mint: pool.tokenXMint, symbol: pool.tokenX, amount: Number(u.balanceTokenX.amount), priceUsd: px },
          { mint: pool.tokenYMint, symbol: pool.tokenY, amount: Number(u.balanceTokenY.amount), priceUsd: py },
        ],
      });
    });
  });
  return perPool.flat();
}

interface DammToken { address: string; symbol: string; decimals: number }
interface DammPosition {
  position_address: string;
  pool_address: string;
  token_x: DammToken;
  token_y: DammToken;
  current_position: {
    current_deposits: { amount_x: number; amount_y: number; amount_x_usd?: number; amount_y_usd?: number };
    unclaimed_fees?: { amount_x: number; amount_y: number };
    locked_liquidity?: { permanent_locked_pct?: number; unlocked_pct?: number };
  };
}

/** Meteora DAMM v2: open positions with amounts. Permanently locked liquidity can never be withdrawn. */
async function dammV2(wallet: string): Promise<LpPosition[]> {
  "use cache";
  cacheLife("minutes");
  const r = await get<{ data: DammPosition[] }>(`${DAMM}/wallets/${wallet}/open_positions?limit=50`);
  return mapLimit(r.data.slice(0, 12), 3, async (p) => {
    const c = p.current_position;
    const fees = c.unclaimed_fees ?? { amount_x: 0, amount_y: 0 };
    const d = c.current_deposits;
    const px = d.amount_x > 0 ? (d.amount_x_usd ?? 0) / d.amount_x : 0, py = d.amount_y > 0 ? (d.amount_y_usd ?? 0) / d.amount_y : 0;
    const pos = await lpPosition({
      protocol: "Meteora DAMM v2",
      id: p.position_address,
      pool: p.pool_address,
      inRange: null,
      feesUsd: 0,
      lockedPct: Math.min(100, Math.max(0, c.locked_liquidity?.permanent_locked_pct ?? 0)),
      tokens: [
        { mint: p.token_x.address, symbol: p.token_x.symbol, decimals: p.token_x.decimals, amount: d.amount_x + fees.amount_x, priceUsd: px },
        { mint: p.token_y.address, symbol: p.token_y.symbol, decimals: p.token_y.decimals, amount: d.amount_y + fees.amount_y, priceUsd: py },
      ],
    });
    return pos;
  });
}

export async function loadMeteora(wallet: string): Promise<LpPosition[]> {
  const [a, b] = await Promise.all([dlmm(wallet), dammV2(wallet)]);
  return [...a, ...b].filter((p) => p.markUsd >= 1);
}
