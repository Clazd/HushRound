/**
 * Renders the team walkthrough (/how/team) to an MP4 with its voice-over, to
 * send to the team.
 *
 *   npm run video:team                            # docs/HamsRound-team-walkthrough.mp4
 *   npm run video:team -- --frames=900-1199       # a short test range
 *   npm run video:team -- --out=path/to/file.mp4  # another output path
 *
 * Bundles src/demo/team/render-root.tsx (the same TeamDemo composition as the
 * Player, with the app's fonts and Tailwind tokens) and serves public/ for the
 * voice-over MP3s. Uses the Chrome Headless Shell that Playwright installed
 * (%LOCALAPPDATA%\ms-playwright) instead of downloading one; set
 * REMOTION_BROWSER to use another browser executable.
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { enableTailwind } from "@remotion/tailwind-v4";

const ROOT = process.cwd();
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const OUT = resolve(ROOT, arg("out") ?? "docs/HamsRound-team-walkthrough.mp4");
const FRAMES = arg("frames")?.split("-").map(Number);
const INPUT_PROPS = { joinUrl: arg("join-url") ?? "https://hamsround.example/join", course: true };

/** The newest Chrome Headless Shell (or Chromium) that Playwright installed. */
function playwrightBrowser() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "ms-playwright");
  if (!existsSync(base)) return null;
  const builds = readdirSync(base);
  const candidates = [
    ["chromium_headless_shell-", "chrome-headless-shell-win64/chrome-headless-shell.exe"],
    ["chromium_headless_shell-", "chrome-linux/headless_shell"],
    ["chromium_headless_shell-", "chrome-mac/headless_shell"],
    ["chromium-", "chrome-win64/chrome.exe"],
    ["chromium-", "chrome-win/chrome.exe"],
  ];
  for (const [prefix, exe] of candidates) {
    const found = builds
      .filter((d) => d.startsWith(prefix) && /^\d+$/.test(d.slice(prefix.length)))
      .sort((a, b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)))
      .map((d) => join(base, d, exe))
      .find((p) => existsSync(p));
    if (found) return found;
  }
  return null;
}

const browserExecutable = process.env.REMOTION_BROWSER || playwrightBrowser();
console.log(`Browser: ${browserExecutable ?? "(Remotion's own Chrome Headless Shell)"}`);

let lastBundle = -1;
const serveUrl = await bundle({
  entryPoint: join(ROOT, "src/demo/team/render-root.tsx"),
  publicDir: join(ROOT, "public"),
  rootDir: ROOT,
  onProgress: (p) => {
    if (p >= lastBundle + 25 || p === 100) {
      lastBundle = p;
      console.log(`Bundling ${p}%`);
    }
  },
  webpackOverride: (config) => {
    const withTailwind = enableTailwind(config);
    return {
      ...withTailwind,
      resolve: {
        ...withTailwind.resolve,
        alias: { ...withTailwind.resolve?.alias, "@": join(ROOT, "src") },
      },
    };
  },
});

const composition = await selectComposition({ serveUrl, id: "TeamWalkthrough", inputProps: INPUT_PROPS, browserExecutable });
const seconds = (FRAMES ? FRAMES[1] - FRAMES[0] + 1 : composition.durationInFrames) / composition.fps;
console.log(
  `Rendering ${composition.width}×${composition.height} @ ${composition.fps} fps, ${seconds.toFixed(1)} s${FRAMES ? ` (frames ${FRAMES[0]}–${FRAMES[1]})` : ""} → ${OUT}`,
);

let lastRender = -1;
const started = Date.now();
await renderMedia({
  serveUrl,
  composition,
  inputProps: INPUT_PROPS,
  codec: "h264",
  audioCodec: "aac",
  audioBitrate: "128k",
  crf: 23,
  pixelFormat: "yuv420p",
  imageFormat: "jpeg",
  jpegQuality: 90,
  frameRange: FRAMES ? [FRAMES[0], FRAMES[1]] : null,
  outputLocation: OUT,
  overwrite: true,
  browserExecutable,
  onProgress: ({ progress }) => {
    const pct = Math.floor(progress * 100);
    if (pct >= lastRender + 5 || pct === 100) {
      lastRender = pct;
      const min = ((Date.now() - started) / 60000).toFixed(1);
      console.log(`Rendering ${pct}% (${min} min)`);
    }
  },
});

console.log(`Done: ${OUT} (${(statSync(OUT).size / 1024 / 1024).toFixed(1)} MB)`);
