/**
 * §13 Text anonymization (F5): can a simple authorship classifier
 * (character 3-grams, nearest centroid) tell who wrote a comment, before vs
 * after the privacy check rewrites it?
 *
 * Attack model: the professor knows each student's writing from elsewhere
 * (other samples by the same student) and sees one comment.
 *
 * DATA: the plan asks for real writing samples from ~10 consenting
 * classmates. Put them in eval/data/authorship.jsonl (one
 * {"author": "...", "text": "..."} per line; the folder is git-ignored).
 * Without that file this script uses a SYNTHETIC set of 8 made-up writers
 * with exaggerated habits, so the pipeline runs end to end. Synthetic
 * results show the method works; they are not the evaluation result.
 *
 * Rewriter: whatever HUSHROUND_AI_PROVIDER selects (the free local rewriter
 * by default). Run with a real provider for the report numbers.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { aiProvider } from "../src/lib/rewrite/ai-error";
import { rewrite } from "../src/lib/rewrite";
import { fmt, mdTable, save } from "./lib";

type Sample = { author: string; text: string };

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POINTS = [
  "the proof on slide twelve went too fast",
  "the lab instructions were unclear about the deadline",
  "the worked example with the card shuffle really helped",
  "please post the slides before the lecture",
  "the homework took much longer than expected",
  "I did not understand the difference between k-anonymity and l-diversity",
  "the quiz questions did not match what we covered",
  "more practice problems would help before the exam",
  "the pacing in the second half was rushed",
  "the recap at the start of class was useful",
  "the examples about hospitals made the topic click",
  "office hours clash with another course",
];

/** Eight made-up writers, each with exaggerated habits a classifier can latch onto. */
const STYLES: ((s: string, r: () => number) => string)[] = [
  (s) => `honestly ${s.toLowerCase()} lol`,
  (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}. Thank you!!!`,
  (s) => `ok so basically ${s.replace(/you/g, "u").replace(/the /g, "da ")}...`,
  (s) => `In my opinion, ${s.replace(/understand/g, "comprehend")}; furthermore, I would appreciate clarification.`,
  (s) => `${s.toUpperCase()}!!`,
  (s) => `tbh ${s} :/ idk`,
  (s) => `Kindly note that ${s.replace(/really/g, "truly")}, sir.`,
  (s, r) => `${s.replace(/ /g, r() < 0.5 ? "  " : " ")} -- just saying`,
];

function synthetic(): Sample[] {
  const r = rng(13);
  const out: Sample[] = [];
  STYLES.forEach((style, a) => {
    for (let i = 0; i < 8; i++) out.push({ author: `writer-${a + 1}`, text: style(POINTS[Math.floor(r() * POINTS.length)], r) });
  });
  return out;
}

function grams(text: string): Map<string, number> {
  const m = new Map<string, number>();
  const t = ` ${text} `;
  for (let i = 0; i + 3 <= t.length; i++) m.set(t.slice(i, i + 3), (m.get(t.slice(i, i + 3)) ?? 0) + 1);
  return m;
}

function add(into: Map<string, number>, v: Map<string, number>) {
  for (const [k, c] of v) into.set(k, (into.get(k) ?? 0) + c);
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, v] of a) {
    na += v * v;
    dot += v * (b.get(k) ?? 0);
  }
  for (const v of b.values()) nb += v * v;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Leave-one-out: profiles from each author's OTHER originals; classify `probe(i)`. */
function accuracy(samples: Sample[], probe: (i: number) => string): number {
  let hit = 0;
  samples.forEach((s, i) => {
    const profiles = new Map<string, Map<string, number>>();
    samples.forEach((o, j) => {
      if (j === i) return;
      if (!profiles.has(o.author)) profiles.set(o.author, new Map());
      add(profiles.get(o.author)!, grams(o.text));
    });
    const g = grams(probe(i));
    let best = "";
    let bestScore = -1;
    for (const [author, p] of profiles) {
      const sc = cosine(g, p);
      if (sc > bestScore) [best, bestScore] = [author, sc];
    }
    if (best === s.author) hit++;
  });
  return hit / samples.length;
}

const STOP = new Set("the a an and or of to in on for with is was were be it i me my we you that this about at by not did do".split(" "));
const words = (t: string) => new Set(t.toLowerCase().match(/[a-z][a-z-]+/g)?.filter((w) => !STOP.has(w)) ?? []);

export async function run() {
  console.log("Authorship test");
  const file = path.resolve(__dirname, "data/authorship.jsonl");
  const real = existsSync(file);
  const samples: Sample[] = real
    ? readFileSync(file, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l) as Sample)
    : synthetic();
  const rewritten: string[] = [];
  for (const s of samples) {
    const p = await rewrite(s.text, null);
    rewritten.push(p.bullets.join(" "));
  }
  const authors = new Set(samples.map((s) => s.author)).size;
  const before = accuracy(samples, (i) => samples[i].text);
  const after = accuracy(samples, (i) => rewritten[i]);
  // Proxy only: share of the original's content words still present. Humans rate meaning (1–5) for the report.
  const kept =
    samples.reduce((acc, s, i) => {
      const w = words(s.text);
      const r = words(rewritten[i]);
      return acc + (w.size ? [...w].filter((x) => r.has(x)).length / w.size : 1);
    }, 0) / samples.length;
  save(
    "authorship.md",
    [
      "# Text anonymization (F5): authorship attribution",
      "",
      real
        ? `Data: eval/data/authorship.jsonl (${samples.length} samples, ${authors} writers).`
        : `**Data: SYNTHETIC** (${samples.length} samples from ${authors} made-up writers with exaggerated habits). This shows the pipeline works; the report needs real samples from ~10 consenting classmates (see the header of eval/authorship.ts).`,
      `Rewriter: \`${aiProvider()}\`. Classifier: character 3-gram profiles, cosine nearest centroid, leave-one-out.`,
      "",
      mdTable(
        ["", "Attribution accuracy", "Chance level"],
        [
          ["Original comments", `${fmt(100 * before, 1)}%`, `${fmt(100 / authors, 1)}%`],
          ["After the privacy check", `${fmt(100 * after, 1)}%`, `${fmt(100 / authors, 1)}%`],
        ],
      ),
      "",
      `Lower is better: the closer "after" is to chance, the less a comment's style points to its writer. Content words kept (a rough proxy for meaning, not a substitute for the human 1–5 rating): ${fmt(100 * kept, 0)}%.`,
      "",
      "Examples:",
      "",
      ...samples.slice(0, 16).filter((_, i) => i % 8 === 0).flatMap((s, k) => [`- *${s.text}* → ${rewritten[k * 8]}`]),
      "",
    ].join("\n"),
  );
}
