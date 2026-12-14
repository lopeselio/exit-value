# What to record by hand

The automated recorder (`record.py`) covers everything that can run with a read-only or devnet wallet. These are the parts it can't do: your face, and the steps where a real wallet signs a real transaction, or where a site blocks automated browsers. Record them as live screen video (not screenshots); `build.py` cuts them in like any other clip.

## Before you start

- **Browser:** Chrome, normal window, zoom 100%, bookmarks bar hidden (Cmd+Shift+B), no other extensions pinned except Phantom.
- **Window size:** 1280 × 800. Easiest way: open DevTools once, use the device toolbar's "Responsive" at 1280 × 800, or resize until `window.innerWidth` is 1280 in the console. Close DevTools before recording.
- **Recorder:** macOS Cmd+Shift+5 → "Record Selected Portion", drag the box over the page area (below the tab strip). 30 fps is fine. Turn the mic off for screen clips.
- **Cursor:** move slowly and pause about one second on anything you want the viewer to read. Don't scroll fast.
- **Warm the pages:** open each page once before you record, so nothing shows a loading skeleton:
  - https://exit-value-seven.vercel.app/
  - your wallet page, and the token page for the token you'll sell
  - https://exit-value-seven.vercel.app/markets
- **Wallet:** Phantom on **Mainnet** for clips 2–4, **Devnet** for clip 5.
- **Save each clip** into `video/hand/` with the file name given below (`.mov` or `.mp4`).

## 1. Intro to camera: `hand/intro.mov` (15 s)

Crop to your face and shoulders. Plain background, light in front of you. Look into the lens. A script that fits in 15 seconds (about 40 words):

> "Your wallet says your memecoins are worth six figures. That's the last trade price. Try to sell, and thin pools eat a third of it. I built Exit Value to show what your bag is really worth on the way out. Here's how it works."

## 2. Connect your own wallet: `hand/connect.mov` (≈10 s)

1. Start on the home page, cursor resting near the headline.
2. Click **Connect wallet** → pick **Phantom** → approve in the Phantom popup.
3. Your wallet page loads. Hover the three numbers (Displayed value, Exit value, Liquidity haircut) for about 1 s each.
4. Stop.

(Skip this clip if your wallet is nearly empty; the recorded demo wallet already covers the analysis.)

## 3. Sell one safe chunk on mainnet: `hand/sell-chunk.mov` (≈20 s)

This is the "act on it" moment: a real swap, signed in your wallet.

You need a small position (about $10–$50) in a Token-2022 long-tail token, for example a pump.fun token. Tokens from the Trap radar are fine.

1. Open `https://exit-value-seven.vercel.app/token/<that token's mint>`.
2. Scroll slowly to **Exit plan**. Type the size of your position into **I want to sell**.
3. Click **Sell the first chunk now**. If Phantom is the only wallet, it connects straight away; otherwise pick Phantom.
4. The review line appears: "Sell $X of TOKEN for about $Y USDC (Z% below market)". Pause about 2 s on it.
5. Click **Sign in Phantom** → approve in Phantom.
6. "Chunk sold" appears. Click **View transaction** and hold about 3 s on the confirmed Solscan page.
7. Stop.

If your token is a classic SPL token (like WIF, BONK or POPCAT), the button reads **Run this plan from my wallet** instead. That creates a Jupiter recurring order: at least $100 in total and $50 per order. Same steps: review, sign, then **View transaction**. You can cancel the order afterwards at jup.ag/recurring.

## 4. The Blink in a real Blink client: `hand/blink.mov` (≈15 s)

dial.to blocks automated browsers, so this one has to be by hand. It shows the Blink unfurled by a real client.

1. Open `https://dial.to/?action=solana-action:https://exit-value-seven.vercel.app/api/actions/exit/<mint>`, using the same token as clip 3.
2. Pause on the card: grade, "Selling $10K costs …", safe chunk.
3. Type a small amount (e.g. `5`) in **USD amount to sell** → **Sell** → the Phantom popup shows the swap.
4. Approve. dial.to shows the transaction as confirmed. Hold about 2 s.
5. Stop.

## 5. Bet on a drain market with Phantom on devnet: `hand/bet.mov` (≈15 s, optional)

The recorder already places a real devnet bet with a demo key. Doing it with Phantom shows a wallet popup instead.

1. In Phantom: Settings → Developer settings → Testnet mode on → **Solana Devnet**. Get free SOL at https://faucet.solana.com.
2. Open https://exit-value-seven.vercel.app/markets. Hover the WIF market card's liquidity bar (open, drain line, now).
3. Type `0.01` → **Bet hold** → approve in Phantom.
4. "Staked 0.01 SOL on hold. View on explorer" appears. Click it and hold about 2 s on the explorer.
5. Stop.

## What the recorder covers (no action needed)

These are scripted from the live site with real data and real clicks:

- the wallet's exit value and its reality-check quotes
- the exit queue, and the Can I sell? ladder
- the exit plan review
- the Blink preview
- publishing to the exit price oracle on devnet, then the account on the explorer
- the devnet drain market bet
- the collapse replay, and the model-accuracy check

## Time budget

The video must be under 3:00:

| Part | Length |
|---|---|
| Your intro | 0:15 |
| Recorded journey | ~2:15 |
| Your hand-recorded clips | ~0:25 |

The hand clips replace the matching automated shots rather than adding to them.
