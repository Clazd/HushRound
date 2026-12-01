/**
 * Voice-overs for the demos, made once on your computer.
 *
 *   npm run narrate             # the long team demo (/how/team)
 *   npm run narrate:home        # the home page demo (muted by default there)
 *   add -- --all                # every chapter again, not only changed ones
 *
 * Reads ELEVENLABS_API_KEY (and optional ELEVENLABS_VOICE_ID) from .env.local,
 * sends each chapter's narration text (narration.json) to ElevenLabs, saves
 * one mp3 per chapter and writes the lengths to audio.json next to the
 * narration. Only the narration text is sent: no student data.
 *
 * The home demo plays one continuous track instead of a clip per chapter (no
 * gap while each new file loads): its clips are trimmed, checked to fit inside
 * their chapter, and placed at the chapter times in public/audio/home/demo.mp3.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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
  // The clips stay out of public/: the site only serves the joined track.
  home: { dir: "src/demo", out: "assets/voice/home", track: "public/audio/home/demo.mp3" },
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
if (set.track) buildTrack();
writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
console.log(`Done. Lengths are in ${set.dir}/audio.json.`);

/** Joins the trimmed clips into one track, each at its chapter's start (+ VOICE_LEAD). */
function buildTrack() {
  const ts = readFileSync(join(ROOT, set.dir, "timeline.ts"), "utf8");
  const fps = Number(ts.match(/export const FPS = (\d+)/)[1]);
  const lead = Number(ts.match(/export const VOICE_LEAD = (\d+)/)[1]);
  const timeline = [...ts.matchAll(/\{ id: "(\w+)", title: "[^"]*", step: [^,]+, seconds: (\d+) \}/g)].map((m) => ({ id: m[1], seconds: Number(m[2]) }));
  const tmp = mkdtempSync(join(tmpdir(), "voice-"));
  const ffmpeg = (args) => execFileSync("ffmpeg", ["-hide_banner", "-v", "error", "-y", ...args]);
  // Cut the silence ElevenLabs leaves before and after the words.
  const trim = "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse";
  let at = 0;
  let tooLong = false;
  const parts = [];
  for (const c of timeline) {
    const start = at + lead / fps;
    const end = at + c.seconds;
    at = end;
    const clip = join(outDir, `${c.id}.mp3`);
    if (!existsSync(clip)) continue;
    const wav = join(tmp, `${c.id}.wav`);
    ffmpeg(["-i", clip, "-af", trim, "-ar", "44100", "-ac", "1", wav]);
    const len = seconds(wav);
    meta[c.id] = { ...meta[c.id], seconds: len };
    const room = Math.round((end - 0.2 - start) * 100) / 100;
    console.log(`  ${c.id.padEnd(7)} ${String(len).padStart(5)}s of ${room}s`);
    if (len > room) {
      console.error(`  ${c.id} is ${Math.round((len - room) * 100) / 100}s too long: shorten its line in narration.json.`);
      tooLong = true;
    }
    parts.push({ wav, delay: Math.round(start * 1000) });
  }
  if (tooLong) {
    writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
    process.exit(1);
  }
  const inputs = parts.flatMap((p) => ["-i", p.wav]);
  const delays = parts.map((p, i) => `[${i}:a]adelay=${p.delay}:all=1[v${i}]`).join(";");
  const mix = `${parts.map((_, i) => `[v${i}]`).join("")}amix=inputs=${parts.length}:normalize=0:duration=longest,apad=whole_dur=${at},atrim=0:${at}[out]`;
  const out = join(ROOT, set.track);
  mkdirSync(join(out, ".."), { recursive: true });
  ffmpeg([...inputs, "-filter_complex", `${delays};${mix}`, "-map", "[out]", "-ac", "1", "-b:a", "96k", out]);
  rmSync(tmp, { recursive: true, force: true });
  meta.track = { seconds: seconds(out) };
  console.log(`> ${set.track} (${meta.track.seconds}s, one file)`);
}
