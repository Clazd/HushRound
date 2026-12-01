/**
 * §13 Mixing (live questions), measured with the metrics of lecture 13:
 * anonymity set N, P_link = 1/b, anonymity score A = 1 − 1/N, and latency.
 *
 * The app runs a threshold pool mix in rounds: students ask, the professor
 * taps Start vote, and the waiting questions go out as one shuffled batch, only
 * if at least b are waiting; each is kept back for the next vote with
 * probability keep. Uses the app's own batch rule (src/lib/mix/pool.ts).
 */
import { CONFIG } from "../src/lib/config";
import { randomUnitOpen } from "../src/lib/crypto/random";
import { selectBatch } from "../src/lib/mix/pool";
import { fmt, mdTable, save } from "./lib";

type Ask = { id: number; t: number; round?: number };

const LECTURE_MIN = 50;
/** When the professor taps Start vote and it is refused, they try again this much later. */
const RETRY_SEC = 60;

/**
 * One simulated lecture. Questions arrive as a Poisson process (lecture 13,
 * slide 28). The professor taps Start vote `paceMin` minutes into each round;
 * a vote lasts voteWindowSec, and questions asked during it wait for the next
 * round. The target asks at `target` seconds. Returns the batch that carried
 * the target's question and its delay, or null if it never went out.
 */
function lecture(students: number, asksPerStudentPerMin: number, paceMin: number, target: number, keep: number = CONFIG.mix.keep) {
  const end = LECTURE_MIN * 60;
  const asks: Ask[] = [{ id: -1, t: target }];
  for (let s = 0; s < students; s++) {
    let t = 0;
    for (;;) {
      t += -Math.log(randomUnitOpen()) / (asksPerStudentPerMin / 60);
      if (t >= end) break;
      asks.push({ id: s, t });
    }
  }
  asks.sort((a, b) => a.t - b.t);
  let pool: Ask[] = [];
  let next = 0;
  let refused = 0;
  let tap = paceMin * 60;
  let round = 0;
  let kept = false;
  while (tap < end) {
    while (next < asks.length && asks[next].t < tap) {
      const a = { ...asks[next++], round };
      // The app refuses a new question while maxPooled are waiting (the student is told to try next round).
      if (pool.length < CONFIG.gate.maxPooled) pool.push(a);
      else if (a.id === -1) return null;
    }
    const out = selectBatch(pool, CONFIG.gate.maxOpen, keep);
    if (out.length === 0) {
      refused++;
      tap += RETRY_SEC;
      continue;
    }
    pool = pool.filter((a) => !out.includes(a));
    const hit = out.find((a) => a.id === -1);
    // The vote mixes rounds when some question in it was written before the previous vote.
    if (hit) return { delay: tap - hit.t, batch: out.length, refused, mixed: out.some((a) => a.round! < round), kept };
    if (pool.some((a) => a.id === -1)) kept = true;
    round++;
    // Questions asked during the vote join the next round's pool.
    tap += CONFIG.gate.voteWindowSec + paceMin * 60;
  }
  return null;
}

const CASES: [string, number, number][] = [
  ["Busy", 40, 0.2],
  ["Busy", 100, 0.2],
  ["Normal", 40, 0.05],
  ["Quiet", 20, 0.02],
  ["Quiet", 40, 0.02],
];
const label = (name: string, students: number, rate: number) => `${name}: ${students} students, one question each every ${fmt(1 / rate, 0)} min`;

function measured(paceMin: number): string {
  const rows: (string | number)[][] = [];
  const SIMS = 2000;
  for (const [name, students, rate] of CASES) {
    const delays: number[] = [];
    let batch = 0;
    let pLink = 0;
    let refused = 0;
    let n = 0;
    for (let s = 0; s < SIMS; s++) {
      // The target asks at minute 3.5.
      const r = lecture(students, rate, paceMin, 210);
      if (!r) continue;
      n++;
      delays.push(r.delay);
      batch += r.batch;
      pLink += 1 / r.batch;
      refused += r.refused;
    }
    delays.sort((a, b) => a - b);
    const meanDelay = n ? delays.reduce((a, b) => a + b, 0) / n : 0;
    rows.push([
      label(name, students, rate),
      n ? fmt(batch / n, 1) : "–",
      n ? fmt(pLink / n, 2) : "–",
      n ? fmt(1 - pLink / n, 2) : "–",
      "0%",
      `${fmt((100 * (SIMS - n)) / SIMS, 0)}%`,
      n ? fmt(refused / n, 1) : "–",
      n ? `${fmt(meanDelay / 60, 1)} min` : "–",
      n ? `${fmt(delays[Math.floor(0.95 * delays.length)] / 60, 1)} min` : "–",
    ]);
  }
  return mdTable(
    ["Class", "Batch size b (mean)", "P_link = 1/b", "A = 1 − P_link", "Went out alone", `Never went out (${LECTURE_MIN} min)`, "Refused Start vote taps", "Mean delay", "95th pct delay"],
    rows,
  );
}

/**
 * Choosing the pool's keep-back probability p for this project: how often a
 * vote mixes questions from different rounds (the privacy gain: seeing who
 * typed during a round no longer points into that round's vote) against how
 * long a question waits (the cost). A professor starting a vote every 5 min.
 */
export function chooseKeep(ps: number[], paceMin = 5, sims = 2000): string {
  const cases = CASES.filter(([name, students]) => !(name === "Busy" && students === 100) && !(name === "Quiet" && students === 40));
  const rows: (string | number)[][] = [];
  for (const [name, students, rate] of cases) {
    for (const keep of ps) {
      const delays: number[] = [];
      let mixed = 0;
      let kept = 0;
      let n = 0;
      for (let s = 0; s < sims; s++) {
        const r = lecture(students, rate, paceMin, 810, keep); // asks at minute 13.5, after a few rounds
        if (!r) continue;
        n++;
        delays.push(r.delay);
        if (r.mixed) mixed++;
        if (r.kept) kept++;
      }
      delays.sort((x, y) => x - y);
      const mean = n ? delays.reduce((x, y) => x + y, 0) / n : 0;
      rows.push([
        label(name, students, rate),
        fmt(keep, 2),
        `${fmt((100 * mixed) / Math.max(1, n), 0)}%`,
        `${fmt((100 * kept) / Math.max(1, n), 0)}%`,
        `${fmt(mean / 60, 1)} min`,
        `${fmt(delays[Math.floor(0.95 * delays.length)] / 60, 1)} min`,
        `${fmt((100 * (sims - n)) / sims, 0)}%`,
      ]);
    }
  }
  return mdTable(["Class", "Keep-back p", "Vote mixes rounds", "Target waited an extra round", "Mean delay", "95th pct delay", `Never went out (${LECTURE_MIN} min)`], rows);
}

/** Lecture 13, slides 31–32: E[B] = λ·R for a round of R minutes, and the smallest R that reaches b. */
function designRule(paces: number[]): string {
  const b = CONFIG.mix.b;
  const rows = CASES.map(([name, students, rate]) => {
    const lambda = students * rate; // questions per minute for the whole class
    return [label(name, students, rate), fmt(lambda, 1), ...paces.map((r) => fmt(lambda * r, 1)), `${fmt(b / lambda, 1)} min`];
  });
  return [
    `With B_min = b = ${b}: the expected batch is E[B] = λ·R for a round of R minutes, and the smallest round that reaches b is about B_min/λ.`,
    "",
    mdTable(["Class", "λ (questions / min)", ...paces.map((r) => `E[B], round of ${r} min`), "Smallest round for b questions (B_min/λ)"], rows),
    "",
    "The professor sets the round length by tapping Start vote. In a quiet class the tap is refused until b questions are waiting, so the trade-off from the lecture (anonymity or latency) is always settled on the side of anonymity: a question waits longer, but never goes out alone.",
  ].join("\n");
}

export function run() {
  console.log("Mix entropy");
  const PACES = [3, 5, 10];
  save(
    "mix-entropy.md",
    [
      "# Mixing (live questions)",
      "",
      `A threshold pool mix in rounds (lecture 13): students ask, the professor taps Start vote, and the waiting questions (up to ${CONFIG.gate.maxOpen}) go out as one batch in a secret random order, only if at least b = ${CONFIG.mix.b} are waiting. Each waiting question is kept back for the next vote with probability p = ${CONFIG.mix.keep} (at least b still go out). A vote lasts ${CONFIG.gate.voteWindowSec} s; a refused tap is tried again ${RETRY_SEC} s later. Uses the app's own batch function, 2000 simulated ${LECTURE_MIN}-minute lectures per row, Poisson arrivals, the target asking at minute 3.5.`,
      "",
      "## Anonymity and latency",
      "",
      "- **Batch size b**: questions that went out together with the target's question. They appear in a secret random order, so an observer's chance of linking the target's question is **P_link = 1/b** (slide 29), and the anonymity score is **A = 1 − 1/N** with N = b (slide 10).",
      "- **Went out alone**: always 0%. There is no timeout: a round with fewer than b questions can't start.",
      `- **Never went out**: the question was still waiting when the lecture ended (deleted unseen), or it was refused because ${CONFIG.gate.maxPooled} were already waiting. A vote carries at most ${CONFIG.gate.maxOpen}, picked at random, so in a very busy class most questions wait several rounds; in a quiet class the cause is the b = ${CONFIG.mix.b} rule.`,
      "- **Refused Start vote taps**: how often the professor was told \"not enough questions yet\" before the target's round started.",
      "",
      ...PACES.flatMap((p) => [`### Professor starts a vote every ${p} min`, "", measured(p), ""]),
      "## Choosing the keep-back p",
      "",
      "The keep-back is a value for this project, not one copied from the lecture. Its gain: a vote that **mixes rounds** holds a question written before the previous vote, so seeing who typed during a round no longer points into that round's vote. Its cost: waiting. Here the target asks at minute 13.5 and the professor starts a vote every 5 min. (In the busy class, the 12-per-vote limit already holds questions back, so p changes little there.)",
      "",
      chooseKeep([0, 0.1, 0.25, 0.4, 0.5]),
      "",
      `We use **p = ${CONFIG.mix.keep}**: in a normal class almost every vote mixes rounds (about 97%, against about 60% with no keep-back), for 1 to 2 minutes more waiting on average. Above it the mixing barely grows, while the waiting keeps growing and more questions are still waiting when the lecture ends (deleted unseen). In a quiet class the gain is smaller, because nothing is kept back when only b are waiting.`,
      "",
      "## Round length (slides 31–32)",
      "",
      designRule(PACES),
      "",
    ].join("\n"),
  );
}
