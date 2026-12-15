"""Time every shot of script.json and write timeline.js.

  python3 build.py                              # script.json
  EV_SCRIPT=script-part2.json python3 build.py  # another cut

Each shot lasts long enough for its voice-over (real lengths from voice.json once `node voice.mjs` has run,
otherwise WPS words a second) and to play its part of the screen recording at no more than MAXRATE x speed (or the item's own "rate").
Frame counts come from clips/<scene>/.
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
WPS, MAXRATE = 2.5, 1.6
LEAD, GAP, TAIL = 0.6, 0.6, 1.0


def frames(name):
    d = os.path.join(HERE, "clips", name)
    return len([f for f in os.listdir(d) if f.endswith(".jpg")]) if os.path.isdir(d) else 0


def main():
    shots = json.load(open(os.path.join(HERE, os.environ.get("EV_SCRIPT", "script.json"))))
    vpath = os.path.join(HERE, "voice.json")
    voice = json.load(open(vpath)) if os.path.exists(vpath) else {}
    t = LEAD
    for s in shots:
        v = voice.get(s["vo"])
        need, play = (v["dur"] + 0.35 if v else len(s["vo"].split()) / WPS), 0
        for it in s["items"]:
            n = frames(it["clip"])
            a, b = int(it.get("from", 0) * n), int(it.get("to", 1) * n)
            it["frames"], it["start"] = max(1, b - a), a
            play += (b - a) / 30 / it.get("rate", MAXRATE)
        need = max(need, play)
        s["voT0"], s["voT1"] = t, t + need
        s["t0"] = 0 if s is shots[0] else round(t - GAP / 2, 3)
        t += need + GAP
    for a, b in zip(shots, shots[1:]):
        a["t1"] = b["t0"]
    shots[-1]["t1"] = round(shots[-1]["voT1"] + shots[-1].get("tail", TAIL), 3)
    total = shots[-1]["t1"]
    with open(os.path.join(HERE, "timeline.js"), "w") as f:
        f.write("window.TIMELINE = " + json.dumps({"dur": total, "shots": shots}, indent=1) + ";\n")
    print(f"{len(shots)} shots, {total:.1f} s ({int(total // 60)}:{int(total % 60):02d})")
    for s in shots:
        clips = ", ".join(f"{i['clip']}:{i['frames']}f" for i in s["items"])
        print(f"  {s['t0']:6.1f}-{s['t1']:6.1f}  {s['id']:8s} {s['voT1'] - s['voT0']:4.1f}s  {len(s['vo'].split()):3d} words  {clips}")


main()
