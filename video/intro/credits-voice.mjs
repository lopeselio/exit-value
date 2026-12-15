// Voice line for the opening credits (same voice and cache as voice.mjs). Writes intro/credits-voice.json.
//   node intro/credits-voice.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { clipPath, duration, speakAll } from "../../../base-stocks-demo/voice.mjs";

export const LINE = "Exit Value is built on the CoinGecko API. Seventeen endpoints sit behind every number you're about to see.";
await speakAll([LINE]);
const out = { text: LINE, file: clipPath(LINE), dur: duration(clipPath(LINE)) };
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "credits-voice.json"), JSON.stringify(out, null, 1));
console.log(`credits voice: ${out.dur.toFixed(1)} s`);
