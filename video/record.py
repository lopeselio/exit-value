"""Record scripted scenes of the live Exit Value site into clips/<scene>/%05d.jpg (30 fps).

  .venv/bin/python record.py <scene> [<scene> ...]     record those scenes
  .venv/bin/python record.py all                       record every scene

Desktop Chromium at 1280x800 (2x). Frames come from the DevTools screencast, so the window may sit
behind others. A drawn cursor follows the mouse and rings every click. Two demo wallets are offered
through Wallet Standard: a read-only mainnet wallet that holds $WIF (the exit-plan scene stops at the
review, before anything is signed), and a devnet key (.demo-devnet.json) that really signs drain bets.
"""
import re
import base64, json, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parent
URL = "https://exit-value-seven.vercel.app"
WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm"
VIEW = {"width": 1280, "height": 800}
OUTW, OUTH = 1280, 800

CURSOR = """
(() => {
  const mk = () => {
    if (document.getElementById('__cur')) return;
    const c = document.createElement('div'); c.id = '__cur';
    c.innerHTML = '<svg width="26" height="30" viewBox="0 0 26 30"><path d="M2 2 L2 24 L8 18.5 L12.5 28 L16.5 26.2 L12 17 L20 17 Z" fill="#0f2a1f" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';
    c.style.cssText = 'position:fixed;left:-50px;top:-50px;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))';
    document.documentElement.appendChild(c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX - 2 + 'px'; c.style.top = e.clientY - 2 + 'px'; }, true);
    addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.style.cssText = `position:fixed;left:${e.clientX - 20}px;top:${e.clientY - 20}px;width:40px;height:40px;border-radius:50%;border:3px solid #00a35c;
        z-index:2147483646;pointer-events:none;transition:transform .5s ease-out,opacity .5s ease-out;`;
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = 'scale(1.9)'; r.style.opacity = '0'; });
      setTimeout(() => r.remove(), 650);
    }, true);
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', mk) : mk();
})();
"""

# Browser notifications are drawn by the OS, outside the page, so the screencast can't see them. This shows each one the
# app sends, with the app's own title and text, as a macOS-style banner in the corner of the page.
NOTIFY = """
(() => {
  const show = (title, opts) => {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;top:14px;right:14px;width:356px;z-index:2147483646;border-radius:16px;padding:12px 14px;display:flex;gap:11px;'
      + 'background:rgba(246,246,248,.94);backdrop-filter:blur(20px);box-shadow:0 10px 34px rgba(0,0,0,.45);color:#111;'
      + 'font:13px/1.35 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;transform:translateX(400px);transition:transform .45s cubic-bezier(.2,.9,.3,1.15)';
    const icon = (opts && opts.icon) || '/icon.svg';
    box.innerHTML = `<img src="${icon}" style="width:36px;height:36px;border-radius:9px;background:#0b0d10;flex:none">`
      + `<div style="min-width:0"><div style="display:flex;justify-content:space-between;color:#555;font-size:11.5px"><span>Google Chrome · exit-value-seven.vercel.app</span><span>now</span></div>`
      + `<div style="font-weight:700;margin-top:1px"></div><div style="color:#222"></div></div>`;
    box.querySelectorAll('div > div')[1].textContent = title;
    box.querySelectorAll('div > div')[2].textContent = (opts && opts.body) || '';
    document.documentElement.appendChild(box);
    requestAnimationFrame(() => requestAnimationFrame(() => (box.style.transform = 'translateX(0)')));
    setTimeout(() => { box.style.transform = 'translateX(400px)'; setTimeout(() => box.remove(), 600); }, 6500);
  };
  class N { constructor(t, o) { show(t, o); } static get permission() { return 'granted'; } static requestPermission() { return Promise.resolve('granted'); } }
  N.prototype.close = () => {};
  window.Notification = N;
})();
"""

ICON = "data:image/svg+xml;base64," + base64.b64encode(
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0f2a1f"/><path d="M9 11h14v10H9z" fill="none" stroke="#14f195" stroke-width="2.5"/><circle cx="19" cy="16" r="2" fill="#14f195"/></svg>'
).decode()


def wallet_script(address, pubkey, chain, can_sign):
    """A Wallet Standard wallet named 'Demo wallet'. Signing goes to window.__sign (a Python binding)."""
    return """
(() => {
  const account = { address: %(address)s, publicKey: new Uint8Array(%(pubkey)s), chains: [%(chain)s], features: ['solana:signTransaction'], label: 'Demo' };
  const b64 = (u) => btoa(Array.from(u, (x) => String.fromCharCode(x)).join(''));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const wallet = {
    version: '1.0.0', name: 'Demo wallet', icon: %(icon)s, chains: [%(chain)s], accounts: [account],
    features: {
      'standard:connect': { version: '1.0.0', connect: async () => ({ accounts: [account] }) },
      'standard:disconnect': { version: '1.0.0', disconnect: async () => {} },
      'standard:events': { version: '1.0.0', on: () => () => {} },
      'solana:signTransaction': { version: '1.0.0', supportedTransactionVersions: ['legacy', 0],
        signTransaction: async (...inputs) => {
          if (!%(can_sign)s) throw new Error('Demo wallet is read-only');
          const out = [];
          for (const i of inputs) out.push({ signedTransaction: unb64(await window.__sign(b64(i.transaction))) });
          return out;
        } },
    },
  };
  const register = (api) => api.register(wallet);
  addEventListener('wallet-standard:app-ready', (e) => register(e.detail));
  dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { bubbles: false, cancelable: false, composed: false, detail: register }));
})();
""" % {"address": json.dumps(address), "pubkey": json.dumps(pubkey), "chain": json.dumps(chain), "icon": json.dumps(ICON), "can_sign": "true" if can_sign else "false"}


def sign_devnet(tx_b64):
    return subprocess.run(["node", str(ROOT / "sign.cjs")], input=tx_b64, capture_output=True, text=True, check=True).stdout


class Rec:
    def __init__(self, page, name):
        self.page, self.dir = page, ROOT / "live" / name
        self.dir.mkdir(parents=True, exist_ok=True)
        for f in self.dir.glob("*.jpg"):
            f.unlink()
        self.frames = []
        self.gap, self.paused = 0.0, None
        self.page = page
        self.cdp = page.context.new_cdp_session(page)
        self.cdp.on("Page.screencastFrame", self.on_frame)

    def on_frame(self, ev):
        n = len(self.frames)
        (self.dir / f"{n:05d}.jpg").write_bytes(base64.b64decode(ev["data"]))
        self.frames.append(ev["metadata"]["timestamp"] - self.gap)
        self.cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})

    def start(self):
        self.cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 90, "maxWidth": 2560, "maxHeight": 1600, "everyNthFrame": 1})

    def pause(self):
        self.paused = time.time()
        self.cdp.send("Page.stopScreencast")

    def resume(self):
        self.gap += time.time() - self.paused
        self.start()

    def stop(self):
        self.t1 = time.time() - self.gap
        self.cdp.send("Page.stopScreencast")
        time.sleep(0.3)

    def to_clip(self):
        """Hold each frame until the next one (the screencast only sends changes), resampled to 30 fps."""
        if not self.frames:
            return 0
        lines, ts = [], self.frames + [self.t1]
        for i in range(len(self.frames)):
            lines += [f"file '{self.dir / f'{i:05d}.jpg'}'", f"duration {max(0.001, ts[i + 1] - ts[i]):.4f}"]
        lines.append(f"file '{self.dir / f'{len(self.frames) - 1:05d}.jpg'}'")
        (self.dir / "list.txt").write_text("\n".join(lines) + "\n")
        out = ROOT / "clips" / self.dir.name
        out.mkdir(parents=True, exist_ok=True)
        for f in out.glob("*.jpg"):
            f.unlink()
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(self.dir / "list.txt"),
                        "-vf", f"fps=30,scale={OUTW}:{OUTH}:flags=lanczos", "-q:v", "2", "-start_number", "1", str(out / "%05d.jpg")], check=True)
        n = len(list(out.glob("*.jpg")))
        print(f"{self.dir.name}: {n} frames ({n / 30:.1f} s)", flush=True)
        return n


# ---------------------------------------------------------------- helpers

def wait(s):
    # Sleep through Playwright so screencast frames keep arriving (time.sleep blocks them, freezing animations).
    if REC and not REC[0].page.is_closed(): REC[0].page.wait_for_timeout(s * 1000)
    else: time.sleep(s)


def scroll(pg, dy, dur=1.2):
    pg.evaluate("""([dy, dur]) => new Promise((done) => {
      const y0 = scrollY, t0 = performance.now();
      const ease = (x) => x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3) / 2;
      const step = (now) => { const k = Math.min(1, (now - t0) / (dur * 1000)); scrollTo(0, y0 + dy * ease(k)); k < 1 ? requestAnimationFrame(step) : done(); };
      requestAnimationFrame(step);
    })""", [dy, dur])


def scroll_to(pg, selector_text, offset=80, dur=1.4):
    """Scroll so the first heading starting with the text sits `offset` px from the top."""
    y = pg.evaluate("""([t]) => { const e = [...document.querySelectorAll('h1,h2,h3,p,span,div')].find((x) => x.children.length === 0 && (x.innerText || '').trim().startsWith(t) && x.getBoundingClientRect().height > 0);
      return e ? e.getBoundingClientRect().top : null; }""", [selector_text])
    if y is None:
        print(f"  (no '{selector_text}' on page)")
        return
    scroll(pg, y - offset, dur)


MOUSE = {"x": 640, "y": 400}
REC = []


def glide(pg, x, y, dur=0.6):
    x0, y0 = MOUSE["x"], MOUSE["y"]
    steps = max(8, int(dur * 60))
    for i in range(1, steps + 1):
        k = i / steps
        k = k * k * (3 - 2 * k)
        pg.mouse.move(x0 + (x - x0) * k, y0 + (y - y0) * k)
        time.sleep(dur / steps)
    MOUSE.update(x=x, y=y)


def click(pg, locator, pause=0.5, glide_s=0.6):
    loc = locator.first
    loc.scroll_into_view_if_needed()
    box = loc.bounding_box()
    glide(pg, box["x"] + box["width"] / 2, box["y"] + box["height"] / 2, glide_s)
    wait(0.15)
    pg.mouse.down(); wait(0.06); pg.mouse.up()
    wait(pause)


def warm(path, timeout=180):
    """Load a page once off camera so the recording gets the cached render."""
    subprocess.run(["curl", "-s", "-o", "/dev/null", "-m", str(timeout), URL + path])


# ---------------------------------------------------------------- scenes
# One journey: connect a wallet, see what it's really worth, follow its $WIF bag into an exit plan,
# share the grade as a Blink, publish the exit price on Solana, and bet on the WIF pool draining.

def landed(pg, text, timeout=240_000):
    """Hold the camera while a page loads, so the clip cuts straight to the loaded page."""
    REC[0].pause()
    pg.get_by_text(text).first.wait_for(timeout=timeout)
    wait(1.5)
    REC[0].resume()


def connect(pg):
    warm(f"/wallet/{JOURNEY}")
    pg.goto(URL + "/"); pg.wait_for_load_state("networkidle"); wait(2)
    yield
    wait(2.6)
    glide(pg, 360, 250, 1.4); wait(2.2)
    glide(pg, 520, 470, 1.2); wait(1.8)
    click(pg, pg.get_by_role("button", name="Connect Demo wallet"), 0.4)
    pg.wait_for_url("**/wallet/**", timeout=60_000)
    landed(pg, "Reality check")
    wait(1.0)
    glide(pg, 420, 330, 1.0); wait(1.4)
    glide(pg, 720, 330, 0.9); wait(3.4)


def wallet(pg):
    pg.goto(URL + f"/wallet/{JOURNEY}"); pg.get_by_text("Reality check").first.wait_for(timeout=240_000); wait(2.5)
    scroll_to(pg, "Reality check", 70, 0.05); wait(1)
    yield
    wait(1.6)
    row = pg.locator("tr", has_text="$WIF").first.bounding_box()
    glide(pg, 300, row["y"] + row["height"] / 2, 1.1); wait(0.6)
    glide(pg, 860, row["y"] + row["height"] / 2, 1.3); wait(3.6)


def queue(pg):
    pg.goto(URL + f"/wallet/{JOURNEY}"); pg.get_by_text("Exit queue").first.wait_for(timeout=240_000); wait(2.5)
    scroll_to(pg, "Exit queue", 70, 0.05); wait(1)
    yield
    wait(1.4)
    card = pg.locator("div.border-sol", has_text="$WIF").first
    b = card.bounding_box()
    glide(pg, b["x"] + 60, b["y"] + 150, 1.0); wait(1.2)
    glide(pg, b["x"] + b["width"] - 60, b["y"] + 210, 1.0); wait(2.4)
    click(pg, card.get_by_role("link", name="Run this plan"), 0.3)
    pg.wait_for_url("**/token/**", timeout=60_000)
    landed(pg, "Can I sell?")
    wait(2.0)


def token(pg):
    pg.goto(URL + f"/token/{WIF}?sell={SELL}"); pg.get_by_text("Can I sell?").first.wait_for(timeout=240_000); wait(2.5)
    yield
    wait(2.4)
    scroll_to(pg, "Can I sell?", 60, 1.6); wait(1.2)
    glide(pg, 1050, 400, 1.2); wait(3.2)


def plan(pg):
    pg.goto(URL + f"/token/{WIF}?sell={SELL}"); pg.get_by_text("Exit plan").first.wait_for(timeout=240_000); wait(2.5)
    scroll_to(pg, "Exit plan", 60, 0.05); wait(1)
    yield
    wait(2.4)
    click(pg, pg.get_by_role("button", name="Run this plan from my wallet"), 0.4)
    pg.get_by_text("Your tokens go into").first.wait_for(timeout=90_000)
    wait(1.4)
    b = pg.get_by_role("button", name="Sign in Demo wallet").first.bounding_box()
    glide(pg, b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, 0.8)
    wait(3.4)


def blink(pg):
    import http.server, socketserver, threading
    from urllib.parse import quote
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), lambda *a, **k: Quiet(*a, directory=str(ROOT), **k))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    action = f"{URL}/api/actions/exit/{WIF}"
    pg.goto(f"http://127.0.0.1:{httpd.server_address[1]}/blink-preview.html?action={quote(action, safe='')}&account={JOURNEY}")
    pg.wait_for_function("window.ready === true", timeout=60_000); wait(2.5)
    yield
    wait(2.2)
    dy = pg.evaluate("() => document.querySelector('.body').getBoundingClientRect().bottom + 90 - innerHeight")
    scroll(pg, dy, 1.8); wait(1.4)
    click(pg, pg.locator(".row input"), 0.2)
    pg.keyboard.type("500", delay=120); wait(0.5)
    click(pg, pg.locator(".row .btn"), 0.3)
    pg.get_by_text("Ready to sign").first.wait_for(timeout=60_000)
    wait(3.2)
    httpd.shutdown()


def oracle(pg):
    pg.goto(URL + f"/token/{WIF}"); pg.get_by_text("Exit price oracle").first.wait_for(timeout=240_000); wait(2.5)
    scroll_to(pg, "Exit price oracle", 60, 0.05)
    pg.locator("button:has-text('Refresh on-chain'), button:has-text('Publish to Solana')").first.wait_for(timeout=60_000); wait(1)
    yield
    wait(2.4)
    click(pg, pg.locator("button:has-text('Refresh on-chain'), button:has-text('Publish to Solana')"), 0.3)
    try:
        pg.get_by_text("Published, view transaction").first.wait_for(timeout=60_000)
    except Exception:
        print("  (publish did not confirm in time)")
    wait(2.2)
    href = pg.locator("a:has-text('Oracle account')").first.get_attribute("href")
    click(pg, pg.locator("a:has-text('Oracle account')"), 0.1)
    REC[0].pause()
    pg.goto(href)
    pg.get_by_text("Assigned Program Id").first.wait_for(timeout=90_000)
    try:
        pg.get_by_role("button", name="OPT-OUT").click(timeout=8_000)
    except Exception:
        pass
    wait(1.5)
    REC[0].resume()
    wait(2.5)
    scroll(pg, 380, 1.6); wait(3)


def markets(pg):
    """Claim a settled market the demo wallet won, open a new market on a trending pool, then bet on it. All devnet."""
    pg.goto(URL + "/markets"); pg.locator(f"#market-{MARKET}").wait_for(timeout=120_000); wait(2.5)
    yield
    wait(1.4)
    card = pg.locator(f"#market-{MARKET}")
    y = card.evaluate("(e) => e.getBoundingClientRect().top")
    scroll(pg, y - 70, 1.4); wait(1.4)
    if card.get_by_role("button", name="Claim winnings").count():
        click(pg, card.get_by_role("button", name="Claim winnings"), 0.4)
        pick = pg.get_by_role("button", name="Demo wallet")
        if pick.count():
            click(pg, pick, 0.3)
        try:
            card.get_by_text(re.compile(r"^(Claimed\.|.*claimed.*)$", re.I)).first.wait_for(timeout=60_000)
        except Exception:
            print("  (claim did not confirm in time)")
        wait(2.4)
    scroll_to(pg, "Open a market", 70, 1.6); wait(1.2)
    row = pg.locator("div", has=pg.get_by_role("button", name="Open market")).filter(has_text="liquidity").last
    first = pg.get_by_role("button", name="Open market").first
    sel = pg.locator("select[id^='d-']").first
    glide_to = sel.bounding_box(); glide(pg, glide_to["x"] + 60, glide_to["y"] + 18, 0.8)
    sel.select_option("3600"); wait(0.8)
    click(pg, first, 0.3)
    pg.wait_for_url(re.compile(r"#market-\d+$"), timeout=90_000)
    mid = pg.url.rsplit("-", 1)[1]
    new = pg.locator(f"#market-{mid}")
    new.wait_for(timeout=60_000); wait(1.2)
    y = new.evaluate("(e) => e.getBoundingClientRect().top")
    scroll(pg, y - 70, 1.2); wait(1.6)
    click(pg, new.locator(f"#amt-{mid}"), 0.2)
    pg.keyboard.press("Meta+A"); pg.keyboard.press("Backspace")
    pg.keyboard.type("0.005", delay=120); wait(0.5)
    click(pg, new.get_by_role("button", name="Bet drain"), 0.4)
    pick = pg.get_by_role("button", name="Demo wallet")
    if pick.count():
        click(pg, pick, 0.3)
    try:
        new.get_by_text("View on explorer").first.wait_for(timeout=60_000)
    except Exception:
        print("  (bet did not confirm in time)")
    wait(3.5)


def rescue(pg):
    pg.goto(URL + f"/wallet/{JOURNEY}"); pg.get_by_text("Reality check").first.wait_for(timeout=240_000); wait(2.5)
    yield
    wait(1.6)
    click(pg, pg.get_by_role("link", name="Rescue plan"), 0.3)
    pg.wait_for_url("**/rescue", timeout=60_000)
    landed(pg, "Patience recovers")
    wait(1.2)
    glide(pg, 260, 330, 1.0); wait(1.2)
    glide(pg, 1010, 330, 1.2); wait(2.0)
    scroll_to(pg, "Position by position", 60, 1.4); wait(1.0)
    glide(pg, 760, 300, 1.0); wait(3.0)


def stockexit(pg):
    pg.goto(URL + f"/token/{WIF}?sell={SELL}"); pg.get_by_text("Exit plan").first.wait_for(timeout=240_000); wait(2.5)
    scroll_to(pg, "Exit plan", 60, 0.05)
    pg.wait_for_function("document.querySelector('select') && document.querySelector('select').options.length > 1", timeout=180_000); wait(1)
    yield
    wait(2.0)
    sel = pg.locator("select").first
    click(pg, sel, 0.4)
    label = sel.locator("option", has_text="SPYx").first.inner_text()
    sel.select_option(label=label); wait(2.2)
    click(pg, pg.get_by_role("button", name="Swap the first chunk into SPYx"), 0.4)
    pg.get_by_text("The way back").first.wait_for(timeout=90_000)
    wait(1.2)
    b = pg.get_by_text("The way back").first.bounding_box()
    glide(pg, b["x"] + 160, b["y"] + 10, 1.0); wait(2.0)
    # Dry-run the real, unsigned swap against mainnet: the demo wallet holds the WIF and the SOL for fees.
    click(pg, pg.get_by_role("button", name="Preview on mainnet"), 0.4)
    pg.get_by_text("Simulated on mainnet").first.wait_for(timeout=60_000)
    wait(0.8)
    b = pg.get_by_text("Simulated on mainnet").first.bounding_box()
    glide(pg, b["x"] + 220, b["y"] + 40, 1.0); wait(2.8)
    b = pg.get_by_role("button", name="Sign in Demo wallet").first.bounding_box()
    glide(pg, b["x"] + b["width"] / 2, b["y"] + b["height"] / 2, 0.8)
    wait(2.0)


def drains(pg):
    pg.goto(URL + "/drains"); pg.get_by_text("Draining: still time to leave").first.wait_for(timeout=240_000); wait(2.5)
    yield
    wait(2.4)
    scroll_to(pg, "Draining: still time to leave", 60, 1.6); wait(1.0)
    row = pg.locator("tbody tr").first.bounding_box()
    glide(pg, 300, row["y"] + row["height"] / 2, 1.0); wait(1.0)
    glide(pg, 760, row["y"] + row["height"] / 2, 1.2); wait(3.0)


def replay(pg):
    pg.goto(URL + "/replay"); pg.get_by_role("button", name=re.compile(r"^(Play|Replay)$")).first.wait_for(timeout=240_000); wait(2.5)
    yield
    wait(2.0)
    scroll_to(pg, "Drain watch would fire", 40, 1.2); wait(1.4)
    click(pg, pg.get_by_role("button", name=re.compile(r"^(Play|Replay)$")), 0.2)
    glide(pg, 900, 520, 1.5)
    wait(14.5)


def stocks(pg):
    pg.goto(URL + "/stocks"); pg.get_by_text("Thinnest exit").first.wait_for(timeout=240_000); wait(2.5)
    yield
    wait(2.4)
    glide(pg, 400, 260, 1.0); wait(1.4)
    scroll(pg, 360, 1.6); wait(1.0)
    glide(pg, 1100, 420, 1.2); wait(3.0)



LOAN_WALLET = "kF1wgCvviUHFZro6DP9UUnER2eP2J2c2DkQbrbiKsWL"  # public wallet with a BONK loan on Kamino (read-only)
LP_WALLET = "78qvdAWeinsWpfBx61tm1hsjvdiGLn8UVnamwLxoVwcG"  # public wallet with PAIN/SOL Meteora DLMM positions (read-only)


def loans(pg):
    pg.goto(URL + f"/wallet/{LOAN_WALLET}"); pg.get_by_text("Loans at exit value").first.wait_for(timeout=240_000); wait(2.5)
    yield
    wait(1.2)
    scroll_to(pg, "Loans at exit value", 60, 1.4); wait(1.0)
    card = pg.locator("div.border-sol", has_text="Loan-to-value at exit value").first
    b = card.bounding_box()
    for label in ("Collateral if sold now", "Loan-to-value on paper", "Loan-to-value at exit value"):
        r = card.get_by_text(label).first.bounding_box()
        glide(pg, b["x"] + b["width"] - 90, r["y"] + r["height"] / 2, 0.9); wait(1.3)
    wait(1.2)
    click(pg, card.get_by_role("link", name=re.compile(r"^Plan the .* unwind$")), 0.3)
    pg.wait_for_url("**/token/**", timeout=60_000)
    pg.get_by_text("Exit plan").first.wait_for(timeout=120_000); wait(1.5)
    scroll_to(pg, "Exit plan", 60, 1.4); wait(1.0)
    glide(pg, 380, 470, 1.0); wait(3.0)


def lp(pg):
    pg.goto(URL + f"/wallet/{LP_WALLET}"); pg.get_by_text("Liquidity positions at exit value").first.wait_for(timeout=240_000); wait(2.5)
    yield
    wait(1.2)
    scroll_to(pg, "Liquidity positions at exit value", 60, 1.4); wait(1.0)
    row = pg.locator("tr", has_text="out of range").first
    b = row.bounding_box()
    glide(pg, b["x"] + 520, b["y"] + 22, 1.0); wait(1.4)
    glide(pg, b["x"] + b["width"] - 60, b["y"] + 22, 1.0); wait(2.0)
    click(pg, row.get_by_role("link", name=re.compile(r"^Plan the .* exit$")), 0.3)
    pg.wait_for_url("**/token/**", timeout=60_000)
    pg.get_by_text("Can I sell?").first.wait_for(timeout=120_000); wait(1.5)
    scroll_to(pg, "Can I sell?", 60, 1.4); wait(1.0)
    glide(pg, 1050, 420, 1.2); wait(2.6)


ALERT_WALLET = "J2iegTG1JetVeYjpCmdeh2tTCMANB1ZDRiGCf24SmgHH"  # sample wallet on the landing page; top holders sold today


def landing_alerts(pg):
    pg.goto(URL + "/"); pg.get_by_role("button", name="Notify me when a pool starts draining").wait_for(timeout=120_000); wait(2.5)
    yield
    wait(1.6)
    glide(pg, 980, 180, 1.0); wait(1.2)           # the live "pools draining now" chips
    click(pg, pg.get_by_role("button", name="Notify me when a pool starts draining"), 0.3)
    pg.get_by_text("draining right now").first.wait_for(timeout=60_000)
    wait(3.4)
    box = pg.get_by_text("draining right now").first.bounding_box()
    glide(pg, box["x"] + 120, box["y"] + 20, 1.0); wait(3.0)


def radar(pg):
    pg.goto(URL + "/"); pg.locator("#radar").wait_for(timeout=120_000)
    pg.locator("#radar table, #radar ul, #radar li").first.wait_for(timeout=240_000); wait(2.0)
    scroll_to(pg, "Trap radar", 70, 0.05); wait(1.0)
    yield
    wait(1.8)
    glide(pg, 420, 330, 1.0); wait(1.2)
    glide(pg, 1000, 420, 1.4); wait(1.4)
    scroll(pg, 300, 1.6); wait(2.4)


def backdoors(pg):
    warm(f"/wallet/{ALERT_WALLET}", 400)
    pg.goto(URL + f"/wallet/{ALERT_WALLET}"); pg.get_by_text("Fake exits").first.wait_for(timeout=400_000); wait(2.0)
    scroll_to(pg, "Back doors", 70, 0.05); wait(1.0)
    yield
    wait(1.6)
    item = pg.get_by_text("transfer fee").first.bounding_box()
    glide(pg, item["x"] + 60, item["y"] + 10, 1.0); wait(2.4)
    f = pg.get_by_text("Fake exits").first.bounding_box()
    glide(pg, f["x"] + 120, f["y"] + 70, 1.2); wait(2.6)


def alerts(pg):
    pg.goto(URL + f"/wallet/{ALERT_WALLET}"); pg.get_by_text("Top holders selling").first.wait_for(timeout=400_000)
    pg.get_by_text(re.compile(r"^sold \$")).first.wait_for(timeout=240_000); wait(1.5)
    scroll_to(pg, "Top holders selling", 70, 0.05); wait(1.0)
    yield
    wait(1.4)
    first = pg.get_by_text(re.compile(r"^sold \$")).first.bounding_box()
    glide(pg, first["x"] + 40, first["y"] + 8, 1.0); wait(1.4)
    click(pg, pg.get_by_role("button", name="Alert me when one sells"), 0.3)
    wait(4.2)
    scroll_to(pg, "Since your last check", 120, 1.4); wait(0.8)
    click(pg, pg.get_by_role("button", name="Watch live + notify me"), 0.3)
    wait(4.6)

SCENES = {f.__name__: f for f in [connect, wallet, queue, rescue, loans, lp, token, plan, stockexit, blink, drains, replay, stocks, oracle, markets,
                                  landing_alerts, radar, backdoors, alerts]}
WALLETS = json.loads((ROOT / "wallets.json").read_text())
JOURNEY = WALLETS["journey"][0]
SELL = 1008657       # the wallet's $WIF balance in USD, as the exit-queue link passes it
MARKET = 1           # drain market on WIF's main pool (EP2ib6…), opened on devnet for the demo


def run(name):
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--force-color-profile=srgb"])
        c = b.new_context(viewport=VIEW, device_scale_factor=2, color_scheme="dark")
        c.add_init_script(CURSOR)
        if name in ("landing_alerts", "alerts"):
            c.add_init_script(NOTIFY)
        if name in ("connect", "plan", "stockexit"):
            addr, key = WALLETS["journey"]
            c.add_init_script(wallet_script(addr, key, "solana:mainnet", False))
        if name == "markets":
            addr, key = WALLETS["devnet"]
            c.add_init_script(wallet_script(addr, key, "solana:devnet", True))
            c.expose_function("__sign", sign_devnet)
        pg = c.new_page()
        MOUSE.update(x=640, y=400)
        gen = SCENES[name](pg)
        next(gen)
        pg.mouse.move(MOUSE["x"], MOUSE["y"])
        rec = Rec(pg, name)
        REC[:] = [rec]
        rec.start()
        try:
            for _ in gen:
                pass
        except Exception as e:
            print(f"{name}: stopped early: {str(e).splitlines()[0]}")
            pg.screenshot(path=str(ROOT / "live" / f"{name}-error.png"))
        rec.stop()
        rec.to_clip()
        b.close()


if __name__ == "__main__":
    names = list(SCENES) if sys.argv[1:] == ["all"] else sys.argv[1:]
    for n in names:
        run(n)
