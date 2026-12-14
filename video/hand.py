"""Turn hand recordings into clips the timeline can use.

  .venv/bin/python hand.py            -> every hand/<name>.mov|.mp4 except intro becomes clips/<name>/%05d.jpg

Screen recordings are cropped to the browser viewport you select with --crop W:H:X:Y (in source pixels),
or used whole if you leave it out, then scaled to 1280x800 at 30 fps like the automated clips.
To use one in the video, add an item {"clip": "<name>", "f": 0, "tr": "push"} to a shot in script.json.
"""
import shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).parent
crop = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--crop=")), None)
for src in sorted([*(ROOT / "hand").glob("*.mov"), *(ROOT / "hand").glob("*.mp4")]):
    if src.stem == "intro":
        continue
    out = ROOT / "clips" / src.stem
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    vf = (f"crop={crop}," if crop else "") + "scale=1280:800:force_original_aspect_ratio=decrease,pad=1280:800:(ow-iw)/2:(oh-ih)/2:color=0x0b0d10,fps=30"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-vf", vf, "-q:v", "3", str(out / "%05d.jpg")], check=True)
    print(f"{src.name} -> clips/{src.stem}/ ({len(list(out.glob('*.jpg')))} frames)")
