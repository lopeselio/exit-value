"""Render the Exit Value demo from demo.html (window.seek(t) is a pure function of time).

  .venv/bin/python render.py probe 3 12 40         -> out/probe.png (contact sheet at those seconds)
  .venv/bin/python render.py music                 -> music.wav (the original soundtrack in music.html, timed to timeline.js)
  .venv/bin/python render.py all                   -> out/Exit-Value-Demo.mp4 (+ -silent.mp4)

Frames stream straight into ffmpeg in 4 parallel parts (never PNG folders), then concat.
Music is optional: put one track at video/music.mp3 (or .m4a/.wav), or set EV_MUSIC=/path/to/track.
If hand/intro.mov (or .mp4) exists, it plays first, full frame, with its own sound.
"""
import base64, http.server, json, os, re, socketserver, subprocess, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parent
OUT = ROOT / "out"
FPS, W, H = 30, 1920, 1080
DUR = json.loads(re.search(r"=\s*(\{.*\});", (ROOT / "timeline.js").read_text(), re.S).group(1))["dur"]


def find(*names):
    return next((ROOT / n for n in names if (ROOT / n).exists()), None)


MUSIC = Path(os.environ["EV_MUSIC"]) if os.environ.get("EV_MUSIC") else find("music.mp3", "music.m4a", "music.wav")
# The composed founder note (intro/compose.py) if it has been made, otherwise the raw camera clip.
# EV_INTRO=none renders a cut without the opening; EV_OUT names the file (default Exit-Value-Demo).
INTRO = None if os.environ.get("EV_INTRO") == "none" else find("out/intro-full.mp4", "out/intro-founder.mp4", "hand/intro.mov", "hand/intro.mp4")
NAME = os.environ.get("EV_OUT", "Exit-Value-Demo")


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), lambda *a, **k: Quiet(*a, directory=str(ROOT), **k))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def page_at(p, port):
    b = p.chromium.launch(args=["--force-color-profile=srgb", "--font-render-hinting=none", "--disable-threaded-animation"])
    pg = b.new_page(viewport={"width": W, "height": H})
    pg.goto(f"http://127.0.0.1:{port}/demo.html?render=1")
    pg.wait_for_function("window.ready === true", timeout=60_000)
    return b, pg


def grab(pg, t):
    pg.evaluate(f"window.seek({t})")
    pg.evaluate("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    return pg.screenshot(clip={"x": 0, "y": 0, "width": W, "height": H})


def music():
    """Render music.html (OfflineAudioContext) to music.wav, sized to the current timeline."""
    httpd, port = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(); pg.goto(f"http://127.0.0.1:{port}/music.html")
        pg.wait_for_function("typeof window.render === 'function'")
        info = pg.evaluate("window.render()")
        data = b"".join(base64.b64decode(pg.evaluate(f"window.chunk({i}, 3000000)")) for i in range(0, info["size"], 3_000_000))
        b.close()
    httpd.shutdown()
    (ROOT / "music.wav").write_bytes(data)
    print(f"music.wav {info['dur']:.1f} s, peak {info['peak']:.2f}")


def ff(*a):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *a], check=True)


def probe(times):
    d = OUT / "probe"; d.mkdir(parents=True, exist_ok=True)
    httpd, port = serve()
    with sync_playwright() as p:
        b, pg = page_at(p, port)
        for i, t in enumerate(times):
            (d / f"{i:02d}.png").write_bytes(grab(pg, t))
        b.close()
    httpd.shutdown()
    rows = (len(times) + 1) // 2
    ff("-i", str(d / "%02d.png"), "-vf", f"scale=960:-1,tile=2x{rows}:padding=8:color=0x333333", "-frames:v", "1", str(OUT / "probe.png"))
    print(OUT / "probe.png")


def stream(a, b, dest):
    httpd, port = serve()
    enc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "png", "-i", "-",
                            "-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-color_range", "tv", "-colorspace", "bt709",
                            "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-g", "60", str(dest)], stdin=subprocess.PIPE)
    with sync_playwright() as p:
        br, pg = page_at(p, port)
        for n in range(a, b):
            enc.stdin.write(grab(pg, n / FPS))
        br.close()
    httpd.shutdown()
    enc.stdin.close(); enc.wait()


def all_parts(parts=4):
    n = int(DUR * FPS)
    step = -(-n // parts)
    procs = [subprocess.Popen([sys.executable, __file__, "part", str(i * step), str(min(n, (i + 1) * step)), f"part{i}.mp4"]) for i in range(parts)]
    for pr in procs:
        assert pr.wait() == 0
    (OUT / "parts.txt").write_text("".join(f"file 'part{i}.mp4'\n" for i in range(parts)))
    ff("-f", "concat", "-safe", "0", "-i", str(OUT / "parts.txt"), "-c", "copy", str(OUT / "Exit-Value-Demo-silent.mp4"))
    demo = OUT / "Exit-Value-Demo-silent.mp4"
    # Sound for the demo part: the voice-over at each shot's voT0 (if voice.json exists), the music underneath,
    # ducked whenever the voice speaks, or silence if there's neither.
    shots = json.loads(re.search(r"=\s*(\{.*\});", (ROOT / "timeline.js").read_text(), re.S).group(1))["shots"]
    vmap = json.loads((ROOT / "voice.json").read_text()) if (ROOT / "voice.json").exists() else {}
    cues = [(s["voT0"], vmap[s["vo"]]["file"]) for s in shots if s.get("vo") in vmap]
    src, fc, n = ["-i", str(demo)], [], 1
    if cues:
        for i, (t, f) in enumerate(cues):
            src += ["-i", f]; ms = int(t * 1000)
            fc.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{i}]"); n += 1
        fc.append("".join(f"[v{i}]" for i in range(len(cues))) + f"amix=inputs={len(cues)}:normalize=0,apad=whole_dur={DUR},atrim=0:{DUR},loudnorm=I=-16,asplit=2[voice][key]")
    if MUSIC:
        src += ["-i", str(MUSIC)]
        fc.append(f"[{n}:a]aloop=loop=-1:size=2e9,atrim=0:{DUR},loudnorm=I={-26 if cues else -20},afade=t=in:d=1.5,afade=t=out:st={DUR - 3}:d=3,aresample=48000,aformat=channel_layouts=stereo[mus]")
        if cues:
            fc.append("[mus][key]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=500[duck]")
            fc.append("[voice][duck]amix=inputs=2:normalize=0,alimiter=limit=0.95[a]")
        else:
            fc.append("[mus]anull[a]")
    elif cues:
        fc.append("[voice]anull[a];[key]anullsink")
    else:
        fc.append(f"anullsrc=r=48000:cl=stereo,atrim=0:{DUR}[a]")
    ff(*src, "-filter_complex", ";".join(fc), "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", str(OUT / "demo-sound.mp4"))
    final = OUT / f"{NAME}.mp4"
    if INTRO:
        # Intro first: scaled into 1920x1080 (letterboxed if needed), 30 fps, its own voice, then the demo.
        v = "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x0b0d10,fps=30,format=yuv420p,setsar=1"
        fc = f"[0:v]{v}[iv];[0:a]aresample=48000,loudnorm=I=-16[ia];[1:v]format=yuv420p,setsar=1[dv];[1:a]aresample=48000[da];[iv][ia][dv][da]concat=n=2:v=1:a=1[v][a]"
        ff("-i", str(INTRO), "-i", str(OUT / "demo-sound.mp4"), "-filter_complex", fc, "-map", "[v]", "-map", "[a]",
           "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(final))
    else:
        ff("-i", str(OUT / "demo-sound.mp4"), "-c", "copy", "-movflags", "+faststart", str(final))
    print(final, "(voice lines:", len(cues), "| music:", MUSIC or "none", "| intro:", INTRO or "none", ")")


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    m = sys.argv[1]
    if m == "probe": probe([float(x) for x in sys.argv[2:]])
    elif m == "part": stream(int(sys.argv[2]), int(sys.argv[3]), OUT / sys.argv[4])
    elif m == "all": all_parts()
    elif m == "music": music()
