/**
 * Voice-overs for the demos, made once on your computer.
 *
 *   npm run narrate             # the long team demo (/how/team)
 *   npm run narrate:home        # the home page demo (muted by default there)
 *   add -- --all                # every chapter again, not only changed ones
 *
 * Reads ELEVENLABS_API_KEY (and optional ELEVENLABS_VOICE_ID) from .env.local,
 * sends each chapter's narration text (narration.json) to ElevenLabs, saves
 * public/audio/<set>/<id>.mp3 and writes the lengths to audio.json next to the
 * narration. Only the narration text is sent: no student data.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
if (existsSync(join(ROOT, ".env.local"))) process.loadEnvFile(join(ROOT, ".env.local"));
const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) {
  console.error("No ELEVENLABS_API_KEY in .env.local. Run scripts/set-elevenlabs-key.ps1 first.");
  process.exit(1);
}
// Brian: a calm, deep American male voice, good for explaining.
const VOICE = process.env.ELEVENLABS_VOICE_ID || "nPczCjzI2devNBz1zQrb";
const MODEL = "eleven_v3";
const ALL = process.argv.includes("--all");
const SETS = {
  team: { dir: "src/demo/team", out: "public/audio/team" },
  home: { dir: "src/demo", out: "public/audio/home" },
};
const setName = process.argv.find((a) => a.startsWith("--set="))?.slice(6) ?? "team";
const set = SETS[setName];
if (!set) {
  console.error(`Unknown --set=${setName}. Use one of: ${Object.keys(SETS).join(", ")}`);
  process.exit(1);
}

const { chapters } = JSON.parse(readFileSync(join(ROOT, set.dir, "narration.json"), "utf8"));
const outDir = join(ROOT, set.out);
mkdirSync(outDir, { recursive: true });
const metaPath = join(ROOT, set.dir, "audio.json");
const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, "utf8")) : {};

function seconds(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]);
  return Math.round(Number(String(out).trim()) * 100) / 100;
}

for (const c of chapters) {
  const hash = createHash("sha256").update(`${VOICE}|${MODEL}|${c.text}`).digest("hex").slice(0, 16);
  const file = join(outDir, `${c.id}.mp3`);
  if (!ALL && meta[c.id]?.hash === hash && existsSync(file)) {
    console.log(`= ${c.id} (unchanged)`);
    continue;
  }
  process.stdout.write(`> ${c.id} ... `);
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": KEY, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text: c.text, model_id: MODEL, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
  });
  if (!res.ok) {
    console.error(`failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
    process.exit(1);
  }
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  meta[c.id] = { seconds: seconds(file), hash };
  console.log(`${meta[c.id].seconds}s`);
  writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
}
writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
console.log(`Done. Lengths are in ${set.dir}/audio.json.`);
