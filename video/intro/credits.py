"""Opening credits: render credits.html frame by frame and lay its voice line under it, then put the founder note
(with captions, from captions.py) in front of it. Writes out/credits.mp4 and out/intro-full.mp4 (render.py uses
intro-full first).

  node intro/credits-voice.mjs          # once: the voice line
  .venv/bin/python intro/credits.py
"""
import json, pathlib, subprocess
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / "out"
FPS, VO_AT = 30, 0.8


def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def main():
    vo = json.loads((HERE / "credits-voice.json").read_text())
    dur = round(VO_AT + vo["dur"] + 0.9, 2)
    silent = OUT / "credits-silent.mp4"
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", str(silent)], stdin=subprocess.PIPE)
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1920, "height": 1080})
        pg.goto((HERE / "credits.html").as_uri())
        pg.wait_for_load_state("networkidle")
        pg.evaluate("document.fonts.ready")
        pg.evaluate(f"window.DUR = {dur}")
        for i in range(int(dur * FPS)):
            pg.evaluate(f"render({i / FPS})")
            enc.stdin.write(pg.screenshot(type="jpeg", quality=95))
        b.close()
    enc.stdin.close(); enc.wait()

    credits = OUT / "credits.mp4"
    ff("-i", str(silent), "-i", vo["file"], "-filter_complex",
       f"[1:a]aresample=48000,adelay={int(VO_AT * 1000)}|{int(VO_AT * 1000)},apad,loudnorm=I=-16[a]",
       "-map", "0:v", "-map", "[a]", "-t", str(dur), "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", str(credits))

    founder = OUT / "intro-founder-subs.mp4"
    if not founder.exists():
        founder = OUT / "intro-founder.mp4"
    full = OUT / "intro-full.mp4"
    v = "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x0b0d10,fps=30,format=yuv420p,setsar=1"
    ff("-i", str(founder), "-i", str(credits), "-filter_complex",
       f"[0:v]{v}[a0];[1:v]{v}[b0];[0:a]aresample=48000,loudnorm=I=-16[a1];[1:a]aresample=48000[b1];[a0][a1][b0][b1]concat=n=2:v=1:a=1[v][a]",
       "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", str(full))
    print(f"founder note, then {credits.name} ({dur:.1f} s) -> {full}")


if __name__ == "__main__":
    main()
