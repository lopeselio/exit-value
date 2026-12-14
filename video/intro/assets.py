"""Render the founder-intro overlays (cards, lower-third, badges, Skip's mouth shapes) to PNGs, and grab the home page
as the background. Run once:  .venv/bin/python intro/assets.py  [--no-bg]"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
NAMES = ["problem", "built", "stack", "name", "tag", "badge", "final"] + [f"skip{m}{e}" for m in range(5) for e in "oc"]

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(device_scale_factor=1)
    for a in NAMES:
        pg.goto(f"file://{HERE}/assets.html?a={a}", wait_until="networkidle")
        pg.wait_for_timeout(150)
        pg.locator("#stage").screenshot(path=str(HERE / f"{a}.png"), omit_background=True)
    if "--no-bg" not in sys.argv:
        bg = b.new_page(viewport={"width": 1920, "height": 1080}, color_scheme="dark")
        bg.goto("https://exit-value-seven.vercel.app/", wait_until="networkidle", timeout=90000)
        bg.wait_for_timeout(1500)
        bg.screenshot(path=str(HERE / "bg.png"))
    b.close()
print("assets ->", HERE)
