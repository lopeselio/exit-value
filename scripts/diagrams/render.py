"""Render the animated flow diagrams in flows.json to docs/diagrams/<id>.gif.

    video/.venv/bin/python scripts/diagrams/render.py            # every flow
    video/.venv/bin/python scripts/diagrams/render.py drains     # one flow
    video/.venv/bin/python scripts/diagrams/render.py --still    # last frame as PNG only

Needs Playwright (Chromium) and ffmpeg.
"""

import functools
import http.server
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parents[1] / "docs" / "diagrams"
FPS = 12
WIDTH = 1000  # GIF width; frames are captured at 1200x680


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(HERE))
    handler.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    still = "--still" in sys.argv
    flows = [f["id"] for f in json.loads((HERE / "flows.json").read_text())]
    ids = args or flows
    OUT.mkdir(parents=True, exist_ok=True)
    srv = serve()
    port = srv.server_address[1]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1200, "height": 680})
        for fid in ids:
            page.goto(f"http://127.0.0.1:{port}/flow.html?flow={fid}")
            page.wait_for_function("document.body.dataset.ready === '1'")
            page.evaluate("document.fonts.ready")
            total = page.evaluate("window.TOTAL")
            if still:
                page.evaluate(f"setT({total})")
                page.screenshot(path=str(OUT / f"{fid}.png"))
                print(f"{fid}.png")
                continue
            tmp = pathlib.Path(tempfile.mkdtemp())
            n = int(total * FPS)
            for i in range(n + 1):
                page.evaluate(f"setT({i / FPS})")
                page.screenshot(path=str(tmp / f"{i:04d}.png"))
            gif = OUT / f"{fid}.gif"
            vf = (
                f"scale={WIDTH}:-1:flags=lanczos,split[a][b];"
                "[a]palettegen=max_colors=128:stats_mode=diff[p];"
                "[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle"
            )
            subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(tmp / "%04d.png"), "-vf", vf, "-loop", "0", str(gif)],
                check=True,
            )
            shutil.rmtree(tmp)
            print(f"{gif.name}  {gif.stat().st_size // 1024} KB, {n + 1} frames")
        browser.close()
    srv.shutdown()


if __name__ == "__main__":
    main()
