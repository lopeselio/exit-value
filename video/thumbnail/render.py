"""Render thumbnail.html to out/thumbnail.png (1920x1080) for X's custom video thumbnail."""
import pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1920, "height": 1080})
    pg.goto((HERE / "thumbnail.html").as_uri()); pg.wait_for_load_state("networkidle"); pg.evaluate("document.fonts.ready")
    pg.screenshot(path=str(HERE.parent / "out" / "thumbnail.png"))
    b.close()
print("out/thumbnail.png")
