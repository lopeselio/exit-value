# Demo video script (target 2:30, hard limit 3:00)

Record at 1440×900, browser zoom 110%, dark mode. Use the live site.

| Time | Screen | Voice-over |
|---|---|---|
| 0:00–0:15 | Home page, Skip relaxed | "Your Solana wallet says one number. The pools say another. Wallets price every long-tail token at its last trade, but if you actually sell into a thin pool, the price slides as you go." |
| 0:15–0:30 | Click sample wallet `J2ie…`. Skeleton with Skip sniffing | "Exit Value takes any wallet, by address or by connecting Phantom, and works out what it's really worth." |
| 0:30–0:55 | Summary: $801K on paper, $520K if sold, −35% | "This wallet shows $800K. If it sold today, it walks away with $520K. A third of it disappears on the way out. Skip is getting nervous." |
| 0:55–1:20 | Reality check table | "For the biggest positions we don't guess. We ask Jupiter for a real sell route for the whole balance. Here the reserves suggested $116K for SI; the live route finds $255K. For tokens with no route at all, the exit value is zero." |
| 1:20–1:50 | Exit queue cards | "Then the part nobody shows you: the exit queue. This wallet is the third-biggest SI holder. If the two holders ahead of it sell first, this position keeps 18% of its value. You're not just selling into a pool, you're racing the other holders to it." |
| 1:50–2:10 | Drain watch, click "Watch live + notify me" | "Drain Watch flags pools being pulled, sellers piling in, and when you alone are most of the liquidity. Turn on live watch and you get a notification when a pool you depend on thins out." |
| 2:10–2:25 | Click Share on X, show OG card | "Share your real net worth in one click." |
| 2:25–2:30 | Footer | "Exit Value. Know your exit before you need it. Data by CoinGecko API, built on Solana." |

## What judges should notice

- CoinGecko is core: 5 on-chain endpoints (wallet balances, PnL, top holders, token pools, liquidity events).
- Wallet-wide, not per-token: one number for the whole wallet.
- Real quotes calibrate the model (implied depth), so the queue math stays honest.
- New idea: the exit queue.
