"""Subtitles for the founder note: one caption per phrase, timed to the narration (captions.json, from a local
Whisper transcript with its slips fixed by hand). The closing line has none: it's already on screen, big.

  .venv/bin/python intro/captions.py      -> out/intro-founder-subs.mp4
"""
import html, json, pathlib, subprocess, tempfile
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / "out"
# Bottom centre, right of the name card in the lower left.
PAGE = """<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@600&display=swap" rel="stylesheet">
<style>html,body{margin:0;width:1920px;height:1080px;background:transparent}
#c{position:absolute;left:560px;right:140px;bottom:62px;display:flex;justify-content:center}
#c span{font-family:Geist,system-ui,sans-serif;font-weight:600;font-size:42px;line-height:1.25;letter-spacing:-.01em;color:#fff;
  background:rgba(8,10,12,.78);padding:12px 26px;border-radius:14px;text-align:center}</style></head>
<body><div id="c"><span>%s</span></div></body></html>"""


def main():
    caps = json.loads((HERE / "captions.json").read_text())
    tmp = pathlib.Path(tempfile.mkdtemp())
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1920, "height": 1080})
        for i, (_, _, text) in enumerate(caps):
            pg.set_content(PAGE % html.escape(text))
            pg.wait_for_load_state("networkidle")
            pg.evaluate("document.fonts.ready")
            pg.screenshot(path=str(tmp / f"c{i}.png"), omit_background=True)
        b.close()
    inputs, chain, last = [], [], "0:v"
    for i, (a, z, _) in enumerate(caps):
        inputs += ["-loop", "1", "-i", str(tmp / f"c{i}.png")]
        fade = f"[{i + 1}:v]format=rgba,fade=in:st={a}:d=0.15:alpha=1,fade=out:st={z - 0.15}:d=0.15:alpha=1[s{i}]"
        chain.append(fade)
        chain.append(f"[{last}][s{i}]overlay=0:0:enable='between(t,{a},{z})'[v{i}]")
        last = f"v{i}"
    src, out = OUT / "intro-founder.mp4", OUT / "intro-founder-subs.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), *inputs,
                    "-filter_complex", ";".join(chain), "-map", f"[{last}]", "-map", "0:a", "-c:v", "libx264", "-crf", "16",
                    "-pix_fmt", "yuv420p", "-c:a", "copy", "-shortest", str(out)], check=True)
    print(f"{len(caps)} captions -> {out}")


if __name__ == "__main__":
    main()
