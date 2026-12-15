/** A small "Sources" chip: hover or focus it to see the API endpoints behind a number. */
export function Sources({ items, align = "left" }: { items: [api: string, what: string][]; align?: "left" | "right" }) {
  return (
    <span className="group relative inline-flex align-middle">
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium text-muted hover:bg-panel-2 hover:text-ink focus-visible:bg-panel-2 focus-visible:text-ink focus-visible:outline-none"
        aria-label="Data sources"
      >
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8 7.2v3.6M8 5.1v.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        Sources
      </button>
      <span
        role="tooltip"
        className={`invisible absolute top-full z-20 mt-2 w-80 rounded-xl border border-edge bg-panel p-3 text-left text-xs font-normal text-ink opacity-0 shadow-2xl transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 ${align === "right" ? "right-0" : "left-0"}`}
      >
        {items.map(([api, what]) => (
          <span key={api} className="block py-1">
            <code className="font-mono text-[11px] text-exit-deep">{api}</code>
            <span className="block text-muted">{what}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

export const SRC = {
  balances: ["CoinGecko /onchain/wallets/{address}/balances", "Every token in the wallet, its balance and last-trade value"] as [string, string],
  pnl: ["CoinGecko /onchain/wallets/{address}/pnl", "Profit and loss per token"] as [string, string],
  reserves: ["CoinGecko total_reserve_in_usd", "Liquidity across all of a token's pools"] as [string, string],
  jupiter: ["Jupiter /swap/v1/quote", "Live quote for selling the whole balance into USDC"] as [string, string],
  holders: ["CoinGecko /onchain/networks/solana/tokens/{mint}/top_holders", "Who holds more than you"] as [string, string],
  pools: ["CoinGecko /onchain/networks/solana/tokens/{mint}/pools", "Each pool's liquidity, buyers and sellers"] as [string, string],
  liquidityEvents: ["CoinGecko /onchain/networks/solana/pools/{pool}/liquidity_events", "Liquidity added and pulled"] as [string, string],
  ohlcv: ["CoinGecko /onchain/networks/solana/pools/{pool}/ohlcv/minute", "15-minute price and volume candles"] as [string, string],
  tokenInfo: ["CoinGecko /onchain/networks/solana/tokens/{mint}/info", "Mint and freeze authority, honeypot flag, holder spread"] as [string, string],
  traders: ["CoinGecko /onchain/networks/solana/tokens/{mint}/top_traders", "Top traders' holdings and paper profit"] as [string, string],
  trades: ["CoinGecko /onchain/networks/solana/pools/{pool}/trades", "Recent buys and sells"] as [string, string],
  token: ["CoinGecko /onchain/networks/solana/tokens/{mint}", "Price, market cap, liquidity"] as [string, string],
  dexPools: ["CoinGecko /onchain/networks/solana/dexes/{dex}/pools", "Busiest pools on each DEX by 24h volume"] as [string, string],
  stocks: ["CoinGecko /coins/markets?category=xstocks-ecosystem", "Tokenized stocks, prices and market caps"] as [string, string],
  platforms: ["CoinGecko /coins/{id}", "The token's Solana address"] as [string, string],
  kamino: ["Kamino /portfolio/{address}", "The wallet's Kamino loans: collateral, debt, liquidation LTV"] as [string, string],
  jupLend: ["Jupiter Lend /lend/v1/borrow/positions", "The wallet's Jupiter Lend loans and each vault's liquidation threshold"] as [string, string],
  orca: ["Orca /v2/solana/positions", "Whirlpool positions held as NFTs, and the tokens inside them"] as [string, string],
  meteora: ["Meteora DLMM and DAMM v2 data APIs", "The wallet's liquidity positions and the tokens inside them"] as [string, string],
};
