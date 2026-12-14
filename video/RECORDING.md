# What to record by hand

The automated recorder (`record.py`) covers everything that works with a read-only or devnet wallet. These are the parts it can't do: your face, the steps where a real wallet signs a real mainnet transaction, and dial.to, which blocks automated browsers. Record them as live screen video, not screenshots; `hand.py` turns them into clips the timeline can use.

## Before you start

- **CoinGecko credits:** every page you load for the first time in an hour costs API calls, and the key is nearly out for the month. Stick to the pages below, and record each clip in one or two takes.
- **Browser:** Chrome, normal window, zoom 100%, bookmarks bar hidden (Cmd+Shift+B), no extensions pinned except Phantom.
- **Window size:** 1280 × 800. Open DevTools once, use the device toolbar's "Responsive" at 1280 × 800 (or resize until `window.innerWidth` is 1280 in the console), then close DevTools.
- **Theme:** leave the site in **Dark** (the default), so the clips match the recorded ones.
- **Recorder:** macOS Cmd+Shift+5 → "Record Selected Portion", box over the page area (below the tab strip). Mic off for screen clips.
- **Cursor:** move slowly, and pause about a second on anything the viewer should read.
- **Warm the pages:** open each page once before you record, so nothing shows a loading state.
- **Save each clip** into `video/hand/` with the file name below (`.mov` or `.mp4`).

## 1. Intro to camera: `hand/intro.mov` (15 s)

Face and shoulders, plain background, light in front of you, look into the lens. About 40 words:

> "Your wallet says your memecoins are worth six figures. That's the last trade price. Try to sell, and thin pools eat a third of it. I built Exit Value to show what your bag is really worth on the way out, and to get you out safely. Here's how."

`render.py` plays this first, full frame, with your voice.

## 2. Exit into a stock, signed for real: `hand/stock-exit.mov` (≈20 s)

The "act on it" moment: a real swap from a memecoin into a tokenized stock, signed in Phantom on mainnet.

You need a small position (about $10–$50) in any token with a pool, for example WIF or BONK.

1. Open `https://exit-value-seven.vercel.app/token/<that token's mint>#exit-plan`.
2. Type the size of your position into **I want to sell**.
3. In **Exit into**, pick **SPYx**. The line under it shows SPYx's Solana liquidity. Pause about 1 s.
4. Click **Swap the first chunk into SPYx** → pick Phantom if asked.
5. The review appears: "Swap $X of TOKEN for N SPYx, worth about $Y", then **The way back**: what selling that SPYx later would cost. Pause about 2 s.
6. Click **Sign in Phantom** → approve in Phantom.
7. "Swapped into SPYx" appears. Click **View transaction** and hold about 3 s on the confirmed Solscan page.
8. Stop.

The recorder already shows the same flow up to the review with a read-only demo wallet; your clip adds the real signature and the confirmed transaction. If you'd rather sell into USDC, leave **Exit into** on USDC and use **Sell the first chunk now** or **Run this plan from my wallet**.

## 3. The stock-exit Blink on dial.to: `hand/blink.mov` (≈15 s)

1. On the same token page, with **SPYx** picked in **Exit into**, click **Share as a Blink**. dial.to opens the card "Exit TOKEN into SPYx".
2. Pause on the card: the exit cost, and what selling SPYx back would cost.
3. Click **Swap $X into SPYx** (or type a small amount in **Sell**) → the Phantom popup shows the swap. Approve, or close the popup if you've already done clip 2.
4. Hold about 2 s. Stop.

## 4. Connect your own wallet: `hand/connect.mov` (≈10 s, optional)

1. Home page, cursor near the headline.
2. **Connect wallet** → Phantom → approve.
3. Your wallet page loads. Hover **Displayed value**, **Exit value** and **Lost on the way out** about 1 s each, then the **Exit health** bar.
4. Stop.

Skip it if your wallet is nearly empty; the demo wallet already covers the analysis.

## What the recorder covers (no action needed)

Scripted on the live site with real data and real clicks, in the dark theme:

- `connect`, `wallet`, `queue`: connect, exit value, live sell quotes, exit queue and holder alerts
- `rescue`: the whole-wallet rescue plan
- `token`: the Can I sell? ladder
- `stockexit`: Exit into SPYx, up to the review and the way-back cost
- `blink`: the Blink preview
- `drains`: pools being drained right now
- `replay`: a real rug replayed, from first pull to empty
- `stocks`: tokenized stocks and their Solana liquidity
- `oracle`: publishing the exit price on devnet, then the account on the explorer

Run with `.venv/bin/python record.py all` once the API key has credits again.

## Putting it together

```bash
.venv/bin/python hand.py          # hand/*.mov -> clips/<name>/ (intro is left for render.py)
python3 build.py                  # times every shot, prints the total
.venv/bin/python render.py all    # out/Exit-Value-Demo.mp4, intro first
```

To use a hand clip in place of a recorded one, change that shot's item in `script.json`, e.g. `"clip": "stock-exit"` in the `stockexit` shot. Music: drop a track at `video/music.mp3`; without one the demo part is silent under your intro.

## Time budget

The video must be under 3:00:

| Part | Length |
|---|---|
| Your intro | 0:15 |
| Recorded journey (13 shots) | ~2:35 |
| Spare | ~0:10 |

Hand clips replace the matching recorded shots rather than adding to them. If the total runs over, drop the `oracle` shot first.
