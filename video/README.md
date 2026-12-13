# Demo video

The demo follows one wallet end to end: connect it, see what it's worth on the way out, follow its $WIF bag into an exit plan, share the grade as a Blink, publish the exit price on Solana, and bet on the WIF pool draining. It's built from recordings of the live site, composed in `demo.html` and rendered to 1080p.

1. `.venv/bin/python record.py all` drives https://exit-value-seven.vercel.app in Chromium (Playwright) and saves each scene to `clips/<scene>/`.
   - The connect and exit plan scenes use a read-only demo wallet (a public mainnet address that holds $WIF, in `wallets.json`). The plan stops at the review step; nothing is signed on mainnet.
   - The drain market scene signs a real devnet bet with the throwaway key in `.demo-devnet.json` (gitignored), on the market `record.py` names in `MARKET`.
2. `python3 build.py` times each shot from `script.json` (caption reading pace and clip length) and writes `timeline.js`.
3. Open `demo.html` in a browser to scrub through it (space plays, arrow keys step).
4. `.venv/bin/python render.py all` renders `out/Exit-Value-Demo.mp4` (frames streamed into ffmpeg, plus a music bed).

There's no voice-over yet: the narration in `script.json` is shown as on-screen captions.
