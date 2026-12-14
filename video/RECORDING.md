# What to record by hand

The automated recorder (`record.py`) covers the whole product walk-through with a read-only demo wallet (a real trader's public address that nothing signs for) and a devnet key. **Nothing in the video spends real money, and you don't need any tokens.** What's left for you is your face, and optionally the Blink on dial.to, which blocks automated browsers. Record them as live screen video; `hand.py` turns screen clips into clips the timeline can use.

## Before you start

- **CoinGecko credits:** every page you load for the first time in an hour costs API calls, and the key is nearly out for the month. Stick to the pages below, and record each clip in one or two takes.
- **Browser:** Chrome, normal window, zoom 100%, bookmarks bar hidden (Cmd+Shift+B), no extensions pinned.
- **Window size:** 1280 × 800. Open DevTools once, use the device toolbar's "Responsive" at 1280 × 800 (or resize until `window.innerWidth` is 1280 in the console), then close DevTools.
- **Theme:** leave the site in **Dark** (the default), so the clips match the recorded ones.
- **Recorder:** macOS Cmd+Shift+5 → "Record Selected Portion", box over the page area (below the tab strip). Mic off for screen clips.
- **Cursor:** move slowly, and pause about a second on anything the viewer should read.
- **Warm the pages:** open each page once before you record, so nothing shows a loading state.
- **Save each clip** into `video/hand/` with the file name below (`.mov` or `.mp4`).

## 1. Founder note to camera: `hand/intro.mov` (about 18 s)

Same style as the base-stocks intro: you, cut out and placed on the Exit Value home page, your face hidden behind a talking Skip the skink, and a card floating in your raised hand for each part of what you say. Then "Know your exit before you need it." fills the screen.

- Waist up, phone or webcam, landscape. Plain background, light in front of you. Leave room above your head.
- Raise one hand to about chest height while you talk about each card; the card sits just above it.
- **Pause for a breath between the four parts.** The cards switch on the three longest pauses.

> *(The problem)* "Your wallet prices every memecoin at its last trade. Try to sell, and thin pools eat a third of it."
> *(What I built)* "So I built Exit Value. It prices your wallet on the way out, and plans the exit."
> *(Built on)* "It runs on CoinGecko's onchain data and Solana: Jupiter, Blinks and our own Anchor program."
> *(Closing line)* "Know your exit before you need it."

Then compose it (about a minute):

```bash
.venv/bin/python intro/assets.py                              # once: the cards, Skip, and the home page as backdrop
../../base-stocks-demo/.venv/bin/python intro/compose.py      # hand/intro.mov -> out/intro-founder.mp4
```

It prints where each card starts. If one lands wrong, pass the three switch points by hand, e.g. `--cuts=6.2,10.5,14.8`. `render.py` uses `out/intro-founder.mp4` if it exists, otherwise the raw clip.

## 2. The stock-exit Blink on dial.to: `hand/blink.mov` (≈10 s, optional)

Shows the Blink unfurled by a real Blink client. No wallet or funds needed: you only show the card, you don't press anything that signs.

1. Open `https://dial.to/?action=solana-action:https://exit-value-seven.vercel.app/api/actions/exit/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm?into=SPYx` (WIF into SPYx).
2. Hold on the card for about 4 s: the exit cost, the safe chunk, and what selling SPYx back would cost. Move the cursor slowly over the buttons without clicking.
3. Stop.

If you skip it, the video uses the recorder's own Blink preview.

## What the recorder covers (no action needed)

Scripted on the live site with real data and real clicks, in the dark theme:

- `connect`, `wallet`, `queue`: connect, exit value, live sell quotes, exit queue and holder alerts
- `rescue`: the whole-wallet rescue plan
- `token`: the Can I sell? ladder
- `stockexit`: Exit into SPYx: the review, the way-back cost, and **Preview on mainnet**, a dry run of the real swap for a funded wallet (it stops before signing)
- `blink`: the Blink preview
- `drains`: pools being drained right now
- `replay`: a real rug replayed, from first pull to empty
- `stocks`: tokenized stocks and their Solana liquidity
- `oracle`: publishing the exit price on devnet, then the account on the explorer

Run with `.venv/bin/python record.py all` once the API key has credits again.

## Putting it together

```bash
.venv/bin/python hand.py          # hand/*.mov -> clips/<name>/ (intro is left for compose.py)
node voice.mjs                    # voice-over for every shot, "Sarah" as in the base-stocks demo (cached)
python3 build.py                  # times every shot to its voice line, prints the total
.venv/bin/python render.py music  # music.wav: the soundtrack, arranged to the timeline
.venv/bin/python render.py all    # out/Exit-Value-Demo.mp4: founder note, then the demo
```

To use a hand clip in place of a recorded one, change that shot's item in `script.json`, e.g. `"clip": "blink"` in the `blink` shot.

**Sound:** the voice-over leads; the music sits under it and dips whenever the voice speaks. `music.html` is an original track made in the browser (no samples): tense while the problem is laid out, moving once you act, a heartbeat while pools drain, warm at the exit. Re-run `render.py music` after `build.py` so it follows the new shot times. To use another track instead, set `EV_MUSIC=/path/to/track.mp3`.

## Time budget

The video must be under 3:00:

| Part | Length |
|---|---|
| Founder note | ~0:18 |
| Recorded journey (13 shots) | ~2:35 |
| Spare | ~0:07 |

Hand clips replace the matching recorded shots rather than adding to them. If the total runs over, drop the `oracle` shot first.
