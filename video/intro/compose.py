"""Founder note: cut you out of the room and put you on the Exit Value home page, hide your face behind a talking
Skip the skink, and float each card in your raised hand while you narrate. Then the closing line, big.

  ../../base-stocks-demo/.venv/bin/python intro/compose.py [hand/intro.mov] [out/intro-founder.mp4] [--cuts=a,b,c]

Needs opencv + mediapipe (the base-stocks venv has both), the models in intro/models/, and the PNGs from assets.py.
The card timings come from the three longest pauses in your voice: problem | what I built | built on | closing line.
Pass --cuts=6.4,10.2,14.5 (seconds) to set them by hand instead.
"""
import subprocess
import sys
import wave
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

HERE = Path(__file__).parent
ROOT = HERE.parent
args = [a for a in sys.argv[1:] if not a.startswith("--")]
opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
SRC = args[0] if args else next(str(p) for p in (ROOT / "hand/intro.mov", ROOT / "hand/intro.mp4") if p.exists())
OUT = args[1] if len(args) > 1 else str(ROOT / "out/intro-founder.mp4")
W, H, FPS = 1920, 1080, 30
(ROOT / "out").mkdir(exist_ok=True)


def rgba(name, scale=1.0):
    im = cv2.imread(str(HERE / f"{name}.png"), cv2.IMREAD_UNCHANGED)
    if im is None:
        sys.exit(f"missing intro/{name}.png: run .venv/bin/python intro/assets.py first")
    return cv2.resize(im, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA) if scale != 1.0 else im


def paste(dst, src, x, y, alpha=1.0):
    """Alpha-blend an RGBA image onto a BGR frame, top-left at (x, y), clipped to the frame."""
    h, w = src.shape[:2]
    x, y = int(round(x)), int(round(y))
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, dst.shape[1]), min(y + h, dst.shape[0])
    if x0 >= x1 or y0 >= y1 or alpha <= 0:
        return
    s = src[y0 - y : y1 - y, x0 - x : x1 - x]
    a = (s[:, :, 3:4].astype(np.float32) / 255.0) * alpha
    dst[y0:y1, x0:x1] = (s[:, :, :3] * a + dst[y0:y1, x0:x1] * (1 - a)).astype(np.uint8)


def scaled(im, k):
    return cv2.resize(im, None, fx=max(k, 0.01), fy=max(k, 0.01), interpolation=cv2.INTER_LINEAR)


def pop(t, t0, t1, dur=0.35):
    """Scale for a card that pops in at t0 with overshoot and shrinks out at t1. 0 when hidden."""
    if t < t0 or t > t1:
        return 0.0
    if t < t0 + dur:
        u = (t - t0) / dur
        return 1 + 0.12 * np.sin(u * np.pi) * (1 - u) * 2 - (1 - u) ** 3
    if t > t1 - 0.22:
        return max(0.0, (t1 - t) / 0.22)
    return 1.0


def ease(u):
    u = min(max(u, 0.0), 1.0)
    return 1 - (1 - u) ** 3


def probe(*a):
    return subprocess.run(["ffprobe", "-v", "error", *a, SRC], capture_output=True, text=True).stdout


# ---- your voice: loudness per frame (Skip's mouth) and the pauses that time the cards ----
wav = HERE / "audio.wav"
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", SRC, "-vn", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", str(wav)], check=True)
with wave.open(str(wav)) as wf:
    sr = wf.getframerate()
    pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768
win = sr // FPS
rms = np.array([np.sqrt(np.mean(pcm[i * win : (i + 1) * win] ** 2) + 1e-9) for i in range(len(pcm) // win + 1)])
db = 20 * np.log10(rms)
floor, peak = np.percentile(db, 10), np.percentile(db, 95)
level = np.clip((db - (floor + 6)) / max(peak - floor - 6, 6), 0, 1)
DUR = len(pcm) / sr

speaking = level > 0.12
first = next((i for i, s in enumerate(speaking) if s), 0) / FPS
last = (len(speaking) - next((i for i, s in enumerate(speaking[::-1]) if s), 0)) / FPS
if "cuts" in opts:
    cuts = [float(x) for x in opts["cuts"].split(",")]
else:
    gaps, run0 = [], None   # (length, middle) of every pause inside the speech
    for i, s in enumerate(speaking):
        t = i / FPS
        if not s and run0 is None:
            run0 = t
        elif s and run0 is not None:
            if first + 1.5 < run0 and t < last - 1.0:
                gaps.append((t - run0, (run0 + t) / 2))
            run0 = None
    gaps = sorted(gaps, reverse=True)
    cuts = []
    for g, mid in gaps:   # the longest pauses, at least 2 s apart
        if all(abs(mid - c) > 2.0 for c in cuts):
            cuts.append(mid)
        if len(cuts) == 3:
            break
    cuts = sorted(cuts)
    if len(cuts) < 3:   # too few clear pauses: split the speech evenly
        cuts = list(np.linspace(first, last, 5)[1:4])
CARDS = [("problem", first + 0.2, cuts[0]), ("built", cuts[0] + 0.1, cuts[1]), ("stack", cuts[1] + 0.1, cuts[2])]
FINAL = (cuts[2], DUR)
print(f"{DUR:.1f} s; cards at {', '.join(f'{k} {a:.1f}-{b:.1f}' for k, a, b in CARDS)}; closing line from {FINAL[0]:.1f}")

# ---- assets ----
bg_site = cv2.resize(cv2.imread(str(HERE / "bg.png")), (W, H))
cards = {k: rgba(k, 1.5) for k, _, _ in CARDS}
skip = {(m, e): rgba(f"skip{m}{e}") for m in range(5) for e in "oc"}
name_lt, tag, badge, final = rgba("name", 0.9), rgba("tag", 0.9), rgba("badge", 0.9), rgba("final")
yy, xx = np.mgrid[0:H, 0:W]
spot = np.exp(-(((xx - W / 2) / 620) ** 2 + ((yy - H * 0.55) / 520) ** 2))[:, :, None]

# ---- models ----
base_opts = lambda f: mpt.BaseOptions(model_asset_path=str(HERE / "models" / f))
VIDEO = vision.RunningMode.VIDEO
seg = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(base_options=base_opts("selfie_segmenter.tflite"), running_mode=VIDEO, output_confidence_masks=True))
face = vision.FaceDetector.create_from_options(vision.FaceDetectorOptions(base_options=base_opts("blaze_face_short_range.tflite"), running_mode=VIDEO))
hands = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(base_options=base_opts("hand_landmarker.task"), running_mode=VIDEO, num_hands=2))

# Decode with ffmpeg so a phone's rotation flag is applied (OpenCV reads the raw, sideways frames).
vals = dict(l.split("=", 1) for l in probe("-select_streams", "v", "-show_entries", "stream=width,height:stream_side_data=rotation", "-of", "default=nw=1").split() if "=" in l)
sw, sh = int(vals["width"]), int(vals["height"])
if abs(int(float(vals.get("rotation", 0)))) in (90, 270):
    sw, sh = sh, sw
# Portrait phone footage: keep the top part (head and shoulders) so you fill the frame and the desk drops out.
# --top=0.62 sets how much of the height to keep.
vf = f"fps={FPS}"
if sh > sw:
    keep = float(opts.get("top", 0.62))
    sh = int(sh * keep) // 2 * 2
    vf = f"crop={sw}:{sh}:0:0,{vf}"
dec = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", SRC, "-vf", vf, "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE)
n = int(DUR * FPS)
enc = subprocess.Popen(
    ["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
     "-i", SRC, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium",
     "-c:a", "aac", "-b:a", "192k", "-shortest", OUT],
    stdin=subprocess.PIPE,
)

mask_s = face_s = hand_s = fade = None
last_hand_t = -9.0
side_left, card_y = True, None
i = 0
while True:
    buf = dec.stdout.read(sw * sh * 3)
    if len(buf) < sw * sh * 3:
        break
    fr = np.frombuffer(buf, np.uint8).reshape(sh, sw, 3).copy()
    t, ts = i / FPS, int(i * 1000 / FPS)
    img = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(cv2.cvtColor(fr, cv2.COLOR_BGR2RGB)))
    fh, fw = fr.shape[:2]

    # You, cut out: the person mask, smoothed over time and softened at the edge.
    m = cv2.GaussianBlur(seg.segment_for_video(img, ts).confidence_masks[0].numpy_view().astype(np.float32), (0, 0), 2.2)
    mask_s = m if mask_s is None else mask_s * 0.45 + m * 0.55
    alpha = np.clip((mask_s - 0.35) / 0.4, 0, 1)
    if fade is None or fade.shape[0] != alpha.shape[0]:
        fade = np.clip((alpha.shape[0] - np.arange(alpha.shape[0])) / (alpha.shape[0] * 0.12), 0, 1)[:, None]
    alpha = alpha * fade
    k = H / fh
    pw = int(fw * k)
    person = cv2.resize(fr, (pw, H))
    a = cv2.resize(alpha, (pw, H))[:, :, None]
    ox = (W - pw) // 2

    # Behind you: the home page, slow push-in, blurred and darkened, with a soft green spotlight.
    z = 1.0 + 0.05 * (t / DUR)
    bz = cv2.resize(bg_site, None, fx=z, fy=z)
    by, bx = (bz.shape[0] - H) // 2, (bz.shape[1] - W) // 2
    frame = cv2.GaussianBlur(bz[by : by + H, bx : bx + W], (0, 0), 3)
    wash = np.zeros_like(frame)
    wash[:] = (18, 16, 12)
    frame = cv2.addWeighted(frame, 0.5, wash, 0.5, 0)
    glow = np.zeros_like(frame, dtype=np.float32)
    glow[:] = (157, 229, 46)   # exit green (BGR)
    frame = (frame * (0.75 + 0.35 * spot) + glow * 0.06 * spot).clip(0, 255).astype(np.uint8)

    x0, x1 = max(ox, 0), min(ox + pw, W)
    aa = a[:, x0 - ox : x1 - ox]
    frame[:, x0:x1] = (person[:, x0 - ox : x1 - ox] * aa + frame[:, x0:x1] * (1 - aa)).astype(np.uint8)

    # Your face -> Skip, mouth following your voice, blinking now and then.
    det = face.detect_for_video(img, ts).detections
    if det:
        bb = max(det, key=lambda d: d.bounding_box.width).bounding_box
        c = ((bb.origin_x + bb.width / 2) * k + ox, (bb.origin_y + bb.height / 2) * k, bb.height * k)
        face_s = c if face_s is None else tuple(0.6 * f + 0.4 * v for f, v in zip(face_s, c))
    if face_s:
        lv = level[min(i, len(level) - 1)]
        im = skip[(int(round(lv * 4)), "c" if (i % 95) in (0, 1, 2) else "o")]
        size, squash = face_s[2] * 2.2, 1 + 0.05 * lv
        pi = cv2.resize(im, (int(size * squash), int(size / squash)))
        paste(frame, pi, face_s[0] - pi.shape[1] / 2, face_s[1] - pi.shape[0] * 0.5 + 6 * np.sin(t * 5.2))

    # Your raised hand -> where the card floats.
    hl = hands.detect_for_video(img, ts).hand_landmarks
    if hl:
        best = min(hl, key=lambda lm: np.mean([p.y for p in lm]))
        px = np.mean([best[j].x for j in (0, 5, 9, 13, 17)]) * fw * k + ox
        py = np.mean([best[j].y for j in (0, 5, 9, 13, 17)]) * H
        hand_s = (px, py) if hand_s is None else (hand_s[0] * 0.55 + px * 0.45, hand_s[1] * 0.55 + py * 0.45)
        last_hand_t = t
    for key, t0, t1 in CARDS:
        s = pop(t, t0, t1)
        if s <= 0:
            continue
        c = cards[key]
        # Beside your head, on the side of your raised hand, at the hand's height; never over Skip.
        fx, fy, fsz = face_s if face_s else (W / 2, H * 0.3, 200)
        half = fsz * 1.15
        left = hand_s[0] < fx if (hand_s and t - last_hand_t < 0.6) else side_left
        side_left = left
        tx = fx - half - 50 - c.shape[1] if left else fx + half + 50
        hy = hand_s[1] if (hand_s and t - last_hand_t < 0.6) else fy + fsz
        ty = hy - c.shape[0] * 0.6
        tx = min(max(tx, 30), W - c.shape[1] - 30)
        ty = min(max(ty, 110), H - c.shape[0] - 150) + 8 * np.sin(t * 2.4)
        card_y = ty if card_y is None else card_y * 0.85 + ty * 0.15   # glide, don't jump
        ty = card_y
        cs = scaled(c, s)
        paste(frame, cs, tx + (c.shape[1] - cs.shape[1]) / 2, ty + (c.shape[0] - cs.shape[0]) / 2)

    # Lower-third and badges.
    u = ease((t - 0.3) / 0.5)
    paste(frame, badge, 50, 46 - (1 - u) * 80, u)
    if t < FINAL[0]:
        u = ease((t - 0.6) / 0.5)
        paste(frame, name_lt, 50 - (1 - u) * 500, H - name_lt.shape[0] - 40, u)
    u = ease((t - 0.9) / 0.5)
    paste(frame, tag, W - tag.shape[1] - 50 + (1 - u) * 400, 46, u)

    # Closing line, big, over a darker frame.
    if t >= FINAL[0]:
        u = ease((t - FINAL[0]) / 0.4)
        frame = (frame * (1 - 0.5 * u)).astype(np.uint8)
        f = scaled(final, 0.9 + 0.1 * u)
        paste(frame, f, (W - f.shape[1]) / 2, H * 0.2 - f.shape[0] / 2 + (1 - u) * 50, u)

    enc.stdin.write(frame.tobytes())
    i += 1
    if i % 90 == 0:
        print(f"{i}/{n}", flush=True)

enc.stdin.close()
enc.wait()
print("done", OUT)
