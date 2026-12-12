# Exit Value

**What your Solana wallet is worth on the way out. Know your exit before you need it.**

**Live:** https://exit-value-seven.vercel.app

Wallets value every token at its last trade price. For long-tail tokens with thin pools, that number is fiction: selling pushes the price down as you go, and the bigger holders of the same token are waiting at the same exit. Exit Value takes any Solana wallet and shows:

- **Exit value**: what each position would actually return if sold now, priced with **live Jupiter sell quotes** for the biggest positions and a pool-reserve model for the rest.
- **Exit queue**: what's left for you if the bigger holders of your tokens sell first.
- **Drain watch**: liquidity being pulled, sellers piling in, and your share of the pool, plus a live watch that notifies you when a pool you depend on thins out.
- **Token exit check**: for any Solana token, a live "Can I sell?" quote ladder, exit safety checks, an A–F exit grade, and the holders sitting on paper profits ahead of you.
- **Trap radar**: trending Solana tokens ranked by how little of their market cap their pools can pay out.
- **Exit plan**: how to sell a position without crashing the price: chunk size, daily pace, days to exit.
- **Back doors and fake exits**: delegate approvals, Token-2022 traps (permanent delegate, transfer fees, transfer hooks, pausable), address-poisoning look-alikes, and impostor tokens.

> Example: a real wallet shows **$801K** on paper. Sold today: **$520K** (−35%). If the two bigger holders of its largest token exit first, that position keeps 18% of its displayed value.

Built for **Long Tail: a CoinGecko API Hackathon on Solana**, Trading & Financial Markets track.

## Brand

Exit Value is designed like emergency-exit wayfinding: concrete walls, sign-ink type (Overpass, a Highway Gothic descendant), exit-sign green, caution amber, and alarm red. The logo is an exit sign whose running figure is a skink bolting through the door with its dropped tail left behind. Solana's purple-to-green gradient runs along the sign's edge.

### Meet Skip

Exit Value's mascot is **Skip the skink**. Skinks survive predators by dropping their tail and running, which is exactly what you want to know before you're in a long-tail token. Skip's mood follows the wallet: relaxed when exits are wide open, sweating when they narrow, and gone (tail left behind) when you're trapped.

## Features

| | |
|---|---|
| Displayed vs. exit value | Wallet-wide total and the gap between them |
| Live sell routes | Jupiter quote for selling the whole balance of each top position into USDC, with the route. "No route" means no on-chain exit at all. |
| Liquidity tiers | Liquid (<5% loss), thin (5–50%), trapped (>50%) |
| Exit queue | Your rank among holders and your exit if the 3 biggest other holders, or everyone bigger than you, sells first |
| Drain watch | Net liquidity removed in 24h (where CoinGecko tracks liquidity events), 1h seller share, 1h price drop, your share of liquidity, unlocked liquidity |
| Since your last check | Liquidity changes since your last visit, stored only in your browser |
| Live watch + notifications | Polls every minute while the tab is open and sends a browser notification when a pool loses 10%+ of its liquidity or a position slips a tier |
| Clean sell size | Largest sale that moves the price less than 2% |
| PnL at exit | Unrealized PnL at displayed value vs. at exit value |
| Exit grade | A–F for the wallet (share of value that survives a sale) and for each token (exit score from the checks below) |
| Token exit ladder | Live Jupiter quotes for selling $100 → $1M of a token; shows where the price breaks |
| Exit safety checks | Honeypot, freeze authority, mint authority, liquidity vs. market cap, top-10 concentration, developer holdings, locked liquidity, profit-taker overhang |
| Profit-taker overhang | Top traders still holding with unrealized profit, compared with pool liquidity |
| Trap radar | Trending Solana pools ranked by liquidity ÷ market cap and the loss on a $10K sale |
| Dead bags | Tokens worth under $1 and the SOL rent locked in their token accounts |
| Exit plan | Chunks under 2% impact and a daily pace capped at 20% of the pool's 24h buy volume; interactive on token pages, per position in the exit queue |
| Who's heading for the exit | 24h buy vs. sell volume across a token's top pools, the biggest recent sells, and which top holders are selling |
| Back doors | Delegate approvals (who can move your tokens, and how much), plus Token-2022 mint traps: permanent delegate, transfer fee (an exit tax), transfer hook, pausable |
| Fake exits | Address poisoning: look-alike addresses matching the first and last 4 characters of addresses you've paid, and whether you've already sent to one |
| Impostor tokens | Tokens using a major symbol (SOL, USDC, JUP, …) with a different mint |
| CSV export | The full exit report as a spreadsheet (`/api/wallet/{address}/csv`) |
| Wallet connect | Phantom, Solflare, Backpack or any Wallet Standard wallet. Read-only: only the public address is used, nothing is signed. |
| Share card | A per-wallet image card for X (`/wallet/{address}/opengraph-image`) |

## How it works

1. **Balances**: CoinGecko returns each token's balance, price, and `total_reserve_in_usd` (liquidity across all of its pools).
2. **Model**: each token's combined liquidity is treated as one 50/50 constant-product pool:
   ```
   side      = reserve_usd / 2
   exit_usd  = side · value / (side + value) · (1 − 0.003)
   ```
3. **Live quotes**: the 8 biggest non-stable positions get a Jupiter quote for the full balance → USDC. The quote replaces the model. We then back out the **implied depth** (the x·y=k reserve that would return that quote), so the exit queue and clean-sell size run on what routers can actually fill, not on raw reserves.
4. **Exit queue**: holders ahead of you sell into the pool first (x·y=k), then you sell into what's left.
5. **Drain signals**: CoinGecko pool data and liquidity events are scored into steady / watch / draining.

Concentrated-liquidity pools and multi-hop routes differ from a single x·y=k pool, which is why live quotes take priority. Treat everything else as an estimate, not a quote. The logic lives in [`src/lib/exit.ts`](src/lib/exit.ts) and [`src/lib/insights.ts`](src/lib/insights.ts).

## How the CoinGecko API is used

All calls run on the server (the key never reaches the browser) and are cached for about a minute with Next.js `use cache`.

| Endpoint | Used for |
|---|---|
| `GET /onchain/wallets/{address}/balances?networks=solana` | Holdings, displayed value, and pool liquidity per token |
| `GET /onchain/wallets/{address}/pnl?networks=solana` | Unrealized PnL per token, re-stated at exit value |
| `GET /onchain/networks/solana/tokens/{token}/top_holders` | Exit queue: who holds more than you |
| `GET /onchain/networks/solana/tokens/{token}/pools` | Main pool, DEX, 1h buyers/sellers, price change, locked liquidity |
| `GET /onchain/networks/solana/pools/{pool}/liquidity_events` | Liquidity added/removed in the last 24h (where tracked, e.g. PumpSwap, Meteora DAMM v2) |
| `GET /onchain/networks/solana/tokens/{token}` | Token price, decimals, market cap, total liquidity |
| `GET /onchain/networks/solana/tokens/{token}/info` | Mint and freeze authority, honeypot flag, holder distribution, developer holdings, image |
| `GET /onchain/networks/solana/tokens/{token}/top_traders` | Profit-taker overhang: top holders' unrealized PnL |
| `GET /onchain/networks/solana/trending_pools` | Trap radar |
| `GET /onchain/networks/solana/wallets/{address}/transfers` | Fake exits: address-poisoning detection over 30 days of transfers |
| `GET /onchain/networks/solana/pools/{pool}/trades` | Who's heading for the exit: big sells and which holders are selling |
| `GET /onchain/networks/solana/pools/{pool}?include_volume_breakdown=true` | Buy vs. sell volume for exit flow and exit plans |
| `GET /onchain/simple/networks/solana/token_price/{mints}` | Valuing what a delegate or a transfer fee can take |

Client: [`src/lib/coingecko.ts`](src/lib/coingecko.ts). The wallet, holder and liquidity-event endpoints need an Analyst plan or higher.

## How Solana is used

- Reads Solana on-chain state for any wallet: SPL and native SOL balances, PnL, holder rankings, and the Solana DEX pools (Raydium, Orca, Meteora, PumpSwap, …) those tokens trade in, via CoinGecko's on-chain Solana data.
- Gets live Solana swap routes from Jupiter to price real exits.
- Reads token accounts and Token-2022 mint extensions directly from Solana RPC (`getTokenAccountsByOwner`, `getMultipleAccounts`) to find delegate approvals, permanent delegates, transfer fees, transfer hooks and pausable mints.
- Connects Solana wallets through the Wallet Standard (Phantom, Solflare, Backpack) to look up your own address.
- Links every result to Solscan and GeckoTerminal for verification.

## Run it locally

Requires Node.js 22+ and a CoinGecko API key with Analyst access or higher.

```bash
git clone https://github.com/lopeselio/exit-value.git
cd exit-value
npm install
cp .env.example .env.local   # then paste your key into .env.local
npm run dev
```

Open http://localhost:3000 and paste a Solana wallet address, connect your wallet, or click a sample wallet.

## Stack

Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, Wallet Standard, `next/og` for share cards. Deployed on Vercel.

## Disclaimer

Estimates are based on pool reserves and quotes at the time of the request. They are not trade offers and not financial advice.

---

Data by [CoinGecko API](https://www.coingecko.com/en/api) · sell routes by [Jupiter](https://jup.ag)
