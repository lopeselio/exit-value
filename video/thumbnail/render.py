"""Render thumbnail.html to out/thumbnail.png (1920x1080) for X's custom video thumbnail.
`render.py part2` renders thumbnail-part2.html to out/thumbnail-part2.png."""
import pathlib, sys
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
NAME = "thumbnail-part2" if sys.argv[1:] == ["part2"] else "thumbnail"
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 1920, "height": 1080})
    pg.goto((HERE / f"{NAME}.html").as_uri()); pg.wait_for_load_state("networkidle"); pg.evaluate("document.fonts.ready")
    pg.screenshot(path=str(HERE.parent / "out" / f"{NAME}.png"))
    b.close()
print(f"out/{NAME}.png")
