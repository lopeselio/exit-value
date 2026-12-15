# Submission drafts

Edit freely before pasting. Numbers were true when written (14 Dec 2026); re-check any you quote on camera.

## Superteam Earn

**Project name:** Exit Value

**One-liner:** What your Solana wallet is really worth on the way out, and the safest way to get out.

**Links**
- Live app: https://exit-value-seven.vercel.app
- Code: https://github.com/lopeselio/exit-value
- Demo video: https://x.com/ElioCodes/status/2132771087633023396
- X post: https://x.com/ElioCodes/status/2132771087633023396

**Description**

Wallets price every token at its last trade. For long-tail Solana tokens that number is fiction: sell a real position into a thin pool and the price slides under you. Exit Value prices a wallet the way it would actually sell.

- **Exit value:** every position priced on the way out. The biggest ones get a live Jupiter quote for the whole balance; the rest are estimated from CoinGecko pool liquidity. The model is a deliberate floor: across 147 test sales of 53 tokens it came in at or below the live quote 90% of the time.
- **Exit queue and holder alerts:** who holds more than you and would drain the pool first, and which of the top 40 holders sold in the last 24 hours, with notifications.
- **Rescue plan:** every stuck position side by side, selling now vs. leaving in chunks the pools can absorb, and what patience recovers.
- **Loans and LP positions at exit value:** Kamino and Jupiter Lend loans with collateral valued at what it would really sell for, so you see when a loan that looks safe is already past its liquidation line. Meteora and Orca LP positions valued as withdraw-and-sell. A real $1.25M JUP loan on Jupiter Lend shows 59% loan-to-value at the oracle price and 131% at exit value.
- **Act on it:** exit plans run from your own wallet as Jupiter recurring orders, or one safe chunk at a time for Token-2022 tokens. Each chunk can go into USDC or straight into a tokenized stock like SPYx, with the cost of selling the stock back shown before you sign, and a dry run of the exact swap on mainnet (`simulateTransaction`) so you see what would land in your wallet first. Every token report is also a Solana Blink.
- **Drain watch, live and replayed:** the same rule that flags a wallet's pools runs across the busiest PumpSwap and Meteora pools right now, and replays real rugs from CoinGecko liquidity events: USQR/SOL would have been flagged 4 h 22 m before it was emptied.
- **Tokenized stocks:** xStocks market cap vs. the liquidity in their Solana pools, with live quotes for $10K and $100K sales.
- **For AI agents:** an MCP server at `/api/mcp` with the same checks as tools (`can_i_sell`, `exit_value`, `defi_positions`, `drain_watch`, `plan_exit`, `preview_transaction` and more), so trading agents check the exit before they buy and size positions to what pools can absorb.
- **On Solana:** an Anchor program on devnet publishes each token's exit price and slippage curve for other programs to read, and runs drain markets where anyone can back drain or hold.

**How the CoinGecko API is used**

Onchain wallet balances and PnL, top holders, top traders, token info, pools, trades, liquidity events, 15-minute OHLCV, trending pools, per-DEX pools, multi-token data, and `/coins/markets` with `/coins/{id}` for tokenized stocks. All calls run on the server; every number in the app has a Sources chip naming its endpoint. Full table in the README.

**How Solana is used**

Wallet Standard connect and signing, Jupiter swaps and recurring orders on mainnet, Solana Actions/Blinks, direct RPC reads of token accounts and Token-2022 extensions (delegates, transfer fees, hooks), and the `exit_value` Anchor program on devnet (`4VVbgPDsGKLfTuDCjfLnrphNmq2XUPy2jPZZ85NnVNxZ`).

## X post

> Your Solana wallet prices every memecoin at its last trade. Try to sell and thin pools eat a third of it.
>
> I built Exit Value for the Long Tail hackathon by @coingecko_api and @superteam:
> 🚪 what your wallet is worth on the way out
> 🧯 a rescue plan for every stuck bag
> 📉 pools being drained right now, and real rugs replayed
> 📈 exit straight into tokenized stocks, as a Blink
>
> https://exit-value-seven.vercel.app

Attach the demo video, or a screenshot of a wallet's Exit health bar.
