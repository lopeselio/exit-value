"""Render thumbnail.html to out/thumbnail.png (1920x1080) for X's custom video thumbnail.
`render.py part2` renders thumbnail-part2.html to out/thumbnail-part2.png.
`render.py article` renders article-header.html (2000x800, 5:2) to out/article-header.png."""
import pathlib, sys
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
ARG = sys.argv[1] if sys.argv[1:] else ""
NAME = {"part2": "thumbnail-part2", "article": "article-header"}.get(ARG, "thumbnail")
W, H = (2000, 800) if ARG == "article" else (1920, 1080)
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": W, "height": H})
    pg.goto((HERE / f"{NAME}.html").as_uri()); pg.wait_for_load_state("networkidle"); pg.evaluate("document.fonts.ready")
    pg.screenshot(path=str(HERE.parent / "out" / f"{NAME}.png"))
    b.close()
print(f"out/{NAME}.png")
