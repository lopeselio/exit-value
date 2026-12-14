// Voice-over for every shot's "vo" line in script.json, in the same voice as the earlier demos:
// ElevenLabs v4 "Sarah" through the Vercel AI Gateway. Reuses ../../base-stocks-demo/voice.mjs, so clips are cached
// in its .tts/ folder by a hash of model, voice and text: a rerun only pays for lines that changed.
// Writes voice.json ({ text: { file, dur } }), which build.py uses to time shots and render.py to place the voice.
//   node voice.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { clipPath, duration, speakAll } from "../../base-stocks-demo/voice.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const lines = JSON.parse(readFileSync(join(HERE, "script.json"), "utf8")).map((s) => s.vo).filter(Boolean);
const chars = await speakAll(lines);
const out = Object.fromEntries(lines.map((t) => [t, { file: clipPath(t), dur: duration(clipPath(t)) }]));
writeFileSync(join(HERE, "voice.json"), JSON.stringify(out, null, 1));
const total = Object.values(out).reduce((s, v) => s + v.dur, 0);
console.log(`${lines.length} lines, ${total.toFixed(1)} s of speech${chars ? `, ${chars} new characters voiced` : ", all cached"}`);
