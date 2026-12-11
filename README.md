# Exit Value

**What your Solana wallet is really worth.**

**Live:** https://exit-value-seven.vercel.app

Wallets value every token at its last trade price. For long-tail tokens with thin pools, that number is fiction: selling pushes the price down as you go. Exit Value takes any Solana wallet and estimates what each position would actually return if sold now, after price impact and fees. It also flags the positions you can't get out of.

> Example: one wallet shows **$238K** in a normal wallet app. Its exit value is **$100K**, a 58% liquidity haircut.

Built for **Long Tail: a CoinGecko API Hackathon on Solana** (Trading & Financial Markets track).

## Features

- **Displayed vs. exit value** for any Solana wallet, plus the size of the gap
- **Liquidity tiers** for every position: liquid (<5% loss), thin (5–50%), trapped (>50%)
- **Clean sell size**: the largest sale that moves the price less than 2%
- **Unrealized PnL at mark vs. at exit**: what your gains look like if you actually sold

## How it works

For each token the wallet holds, CoinGecko returns `total_reserve_in_usd`, the liquidity across all of that token's pools. Exit Value treats that combined liquidity as one 50/50 constant-product (x·y=k) pool and simulates a sale:

```
side      = reserve_usd / 2
exit_usd  = side · value / (side + value) · (1 − 0.003 fee)
haircut   = 1 − exit_usd / value
clean_2%  = 0.02 · side / 0.98            # largest sale with ≤2% price impact
```

Splitting an order optimally across several constant-product pools at the same price behaves like one pool with their combined reserves, so the combined reserve is a fair first estimate. Concentrated-liquidity pools can be deeper near the current price and shallower further away, so treat this as a model, not a quote. Stablecoins are valued at par minus fees.

The model lives in [`src/lib/exit.ts`](src/lib/exit.ts).

## How the CoinGecko API is used

All calls run on the server (the key never reaches the browser), cached for about a minute with Next.js `use cache`.

| Endpoint | Used for |
|---|---|
| `GET /onchain/wallets/{address}/balances?networks=solana` | Holdings, mark value, and `total_reserve_in_usd` (pool liquidity) per token |
| `GET /onchain/wallets/{address}/pnl?networks=solana` | Unrealized PnL per token, re-stated at exit value |

Client: [`src/lib/coingecko.ts`](src/lib/coingecko.ts). The wallet endpoints need an Analyst plan or higher.

## How Solana is used

Exit Value reads Solana onchain state: SPL and native SOL balances of any wallet, and the liquidity of the Solana DEX pools (Raydium, Orca, Meteora, Pump.fun, …) that those tokens trade in, all via CoinGecko's onchain Solana data. Every result links out to Solscan and GeckoTerminal for verification.

## Run it locally

Requires Node.js 22+ and a CoinGecko API key with Analyst access or higher.

```bash
git clone https://github.com/lopeselio/exit-value.git
cd exit-value
npm install
cp .env.example .env.local   # then paste your key into .env.local
npm run dev
```

Open http://localhost:3000 and paste a Solana wallet address, or click one of the sample wallets.

## Stack

Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4.

## Disclaimer

Estimates are based on pool reserves at the time of the request. They are not trade quotes and not financial advice.

---

Data by [CoinGecko API](https://www.coingecko.com/en/api).
