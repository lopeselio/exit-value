"""Agent scene: replay a real session of an AI agent using the live Exit Value MCP server, as screen frames.

transcript.json was extracted from a real `claude -p` run against https://exit-value-seven.vercel.app/api/mcp
(defi_positions, then can_i_sell). This renders agent.html frame by frame into clips/agent/, like record.py does.

  .venv/bin/python agent/agent.py
"""
import json, pathlib, shutil
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / "clips" / "agent"
FPS = 30


def main():
    transcript = json.loads((HERE / "transcript.json").read_text())
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1280, "height": 800})
        pg.add_init_script(f"window.TRANSCRIPT = {json.dumps(transcript)};")
        pg.goto((HERE / "agent.html").as_uri())
        pg.evaluate("document.fonts.ready")
        dur = pg.evaluate("window.DUR")
        for i in range(int(dur * FPS)):
            pg.evaluate(f"render({i / FPS})")
            pg.screenshot(path=str(OUT / f"{i + 1:05d}.jpg"), type="jpeg", quality=92)
        b.close()
    print(f"agent: {int(dur * FPS)} frames ({dur:.1f} s)")


if __name__ == "__main__":
    main()
