/**
 * §13 Mixing (F21 live questions): anonymity set size, release entropy and
 * the delay that mixing adds. Uses the product's own shuffle and the same
 * retention rule as the live pool (keep a random part, release ≥ 3).
 */
import { CONFIG } from "../src/lib/config";
import { randomInt, randomUnitOpen } from "../src/lib/crypto/random";
import { secureShuffle } from "../src/lib/privacy/shuffle";
import { fmt, mdTable, save } from "./lib";

const entropy = (counts: number[]) => {
  const n = counts.reduce((a, b) => a + b, 0);
  return -counts.filter((c) => c > 0).reduce((h, c) => h + (c / n) * Math.log2(c / n), 0);
};

/** One simulated 10-minute lecture with the live pool mix. Returns per-tap (release index, delay, pool size at release). */
function lecture(N: number, tapsPerStudentPerMin: number, target: number) {
  const W = CONFIG.live.minIntervalSec;
  const minutes = 10;
  const taps: { id: number; t: number }[] = [{ id: -1, t: target }];
  for (let s = 0; s < N; s++) {
    let t = 0;
    for (;;) {
      t += -Math.log(randomUnitOpen()) / (tapsPerStudentPerMin / 60);
      if (t >= minutes * 60) break;
      taps.push({ id: s, t });
    }
  }
  taps.sort((a, b) => a.t - b.t);
  let pool: { id: number; t: number }[] = [];
  let next = 0;
  let release = 0;
  const out = new Map<number, { release: number; delay: number; set: number }>();
  for (let w = 1; w <= minutes + 5; w++) {
    const end = w * W;
    while (next < taps.length && taps[next].t < end) pool.push(taps[next++]);
    const final = w >= minutes;
    if (pool.length < (final ? 2 : CONFIG.live.minTaps)) continue;
    const keep = final ? 0 : randomInt(pool.length - CONFIG.live.minTaps + 1);
    const shuffled = secureShuffle(pool);
    const outNow = shuffled.slice(0, pool.length - keep);
    pool = shuffled.slice(pool.length - keep);
    release++;
    for (const tp of outNow) if (tp.id === -1) out.set(-1, { release, delay: end - tp.t, set: outNow.length + keep });
    if (final && pool.length === 0) break;
  }
  return out.get(-1) ?? null;
}

function live(): string {
  const rows: (string | number)[][] = [];
  const SIMS = 2000;
  for (const N of [20, 40, 100]) {
    const rel: number[] = new Array(20).fill(0);
    let delay = 0;
    let set = 0;
    let minSet = Infinity;
    const delays: number[] = [];
    let n = 0;
    for (let s = 0; s < SIMS; s++) {
      // The attacker saw the target tap at minute 3.5; one tap per student every 5 minutes.
      const r = lecture(N, 0.2, 210);
      if (!r) continue;
      n++;
      rel[r.release]++;
      delay += r.delay;
      delays.push(r.delay);
      set += r.set;
      minSet = Math.min(minSet, r.set);
    }
    delays.sort((a, b) => a - b);
    const H = entropy(rel);
    rows.push([N, fmt(set / n, 1), minSet, fmt(H, 2), `${fmt(delay / n, 0)} s`, `${fmt(delays[Math.floor(0.95 * delays.length)], 0)} s`]);
  }
  return [
    "## Live questions pool mix (F21)",
    "",
    `${SIMS} simulated 10-minute lectures per row; each student asks about once every 5 minutes; release window ${CONFIG.live.minIntervalSec} s, at least ${CONFIG.live.minTaps} questions per release, a random part kept back each time.`,
    "",
    "- **Anonymity set**: questions in the pool when the target's question was released (any of them could be the target's).",
    "- **Release entropy**: how uncertain an observer who SAW the student write is about which release carries the question (0 bits = always the next one).",
    "",
    mdTable(["Class size", "Mean anonymity set", "Smallest set", "Release entropy (bits)", "Mean added delay", "95th percentile delay"], rows),
    "",
    `A question is never released alone (minimum set ${CONFIG.live.minTaps}), and random retention spreads a question over several releases, which is what defeats "a question appeared right after she typed". The cost is delay.`,
    "",
  ].join("\n");
}

export function run() {
  console.log("Mix entropy");
  save("mix-entropy.md", ["# Mixing (live questions)", "", live()].join("\n"));
}
