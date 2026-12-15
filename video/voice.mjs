// Voice-over for every shot's "vo" line in script.json, in the same voice as the earlier demos:
// ElevenLabs v4 "Sarah". Reuses ../../base-stocks-demo/voice.mjs, so clips are cached in its .tts/ folder by a hash of
// model, voice and text: a rerun only pays for lines that changed. With ELEVENLABS_API_KEY (env or video/.env.local)
// new lines go straight to ElevenLabs, same model and voice; otherwise through the Vercel AI Gateway.
// Writes voice.json ({ text: { file, dur } }), which build.py uses to time shots and render.py to place the voice.
//   node voice.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { clipPath, duration, speakAll, VOICE } from "../../base-stocks-demo/voice.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
// EV_SCRIPT picks another cut (script-part2.json, ...); its lines are added to voice.json alongside the others.
const lines = JSON.parse(readFileSync(join(HERE, process.env.EV_SCRIPT || "script.json"), "utf8")).map((s) => s.vo).filter(Boolean);
function elevenKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY;
  const env = join(HERE, ".env.local");
  if (!existsSync(env)) return null;
  const m = readFileSync(env, "utf8").match(/^ELEVENLABS_API_KEY=(.+)$/m);
  return m ? m[1].trim().replace(/^"|"$/g, "") : null;
}

/** New lines straight from ElevenLabs (eleven_v4, Sarah), into the same cache the gateway path uses. */
async function speakDirect(texts, key) {
  const todo = [...new Set(texts)].filter((t) => t && !existsSync(clipPath(t)));
  for (const [i, text] of todo.entries()) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: "eleven_v4" }),
    });
    if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`);
    mkdirSync(dirname(clipPath(text)), { recursive: true });
    writeFileSync(clipPath(text), Buffer.from(await r.arrayBuffer()));
    console.log(`  ${i + 1} of ${todo.length}`);
  }
  return todo.reduce((n, t) => n + t.length, 0);
}

const key = elevenKey();
const chars = key ? await speakDirect(lines, key) : await speakAll(lines);
const prev = existsSync(join(HERE, "voice.json")) ? JSON.parse(readFileSync(join(HERE, "voice.json"), "utf8")) : {};
const out = { ...prev, ...Object.fromEntries(lines.map((t) => [t, { file: clipPath(t), dur: duration(clipPath(t)) }])) };
writeFileSync(join(HERE, "voice.json"), JSON.stringify(out, null, 1));
const total = lines.reduce((s, t) => s + out[t].dur, 0);
console.log(`${lines.length} lines, ${total.toFixed(1)} s of speech${chars ? `, ${chars} new characters voiced` : ", all cached"}`);
