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

/**
 * One simulated 10-minute lecture with the live pool mix (threshold-or-timeout,
 * checked once per release window). Returns the target question's release
 * index, delay, anonymity set and whether it went out alone.
 */
function lecture(N: number, asksPerStudentPerMin: number, target: number) {
  const W = CONFIG.live.minIntervalSec;
  const minutes = 10;
  const asks: { id: number; t: number }[] = [{ id: -1, t: target }];
  for (let s = 0; s < N; s++) {
    let t = 0;
    for (;;) {
      t += -Math.log(randomUnitOpen()) / (asksPerStudentPerMin / 60);
      if (t >= minutes * 60) break;
      asks.push({ id: s, t });
    }
  }
  asks.sort((a, b) => a.t - b.t);
  let pool: { id: number; t: number }[] = [];
  let since: number | null = null;
  let next = 0;
  let release = 0;
  for (let w = 1; w <= minutes + 10; w++) {
    const end = w * W;
    while (next < asks.length && asks[next].t < end) {
      if (pool.length === 0) since = asks[next].t;
      pool.push(asks[next++]);
    }
    if (pool.length === 0) continue;
    const timedOut = since !== null && end - since >= CONFIG.gate.maxWaitSec;
    let outNow: { id: number; t: number }[];
    if (pool.length >= CONFIG.live.minTaps) {
      const keep = randomInt(pool.length - CONFIG.live.minTaps + 1);
      const shuffled = secureShuffle(pool);
      outNow = shuffled.slice(0, pool.length - keep);
      pool = shuffled.slice(pool.length - keep);
    } else if (timedOut) {
      outNow = pool;
      pool = [];
    } else continue;
    since = pool.length > 0 ? end : null;
    release++;
    const hit = outNow.find((a) => a.id === -1);
    if (hit) return { release, delay: end - hit.t, set: outNow.length + pool.length, alone: outNow.length === 1 };
  }
  return null;
}

function live(): string {
  const rows: (string | number)[][] = [];
  const SIMS = 2000;
  const CASES: [string, number, number][] = [
    ["Busy", 40, 0.2],
    ["Busy", 100, 0.2],
    ["Normal", 40, 0.05],
    ["Quiet", 20, 0.02],
    ["Quiet", 40, 0.02],
  ];
  for (const [label, N, rate] of CASES) {
    const rel: number[] = new Array(25).fill(0);
    let delay = 0;
    let set = 0;
    let alone = 0;
    const delays: number[] = [];
    let n = 0;
    for (let s = 0; s < SIMS; s++) {
      // The attacker saw the target ask at minute 3.5.
      const r = lecture(N, rate, 210);
      if (!r) continue;
      n++;
      rel[r.release]++;
      delay += r.delay;
      delays.push(r.delay);
      set += r.set;
      if (r.alone) alone++;
    }
    delays.sort((a, b) => a - b);
    rows.push([
      `${label}: ${N} students, one question per student every ${fmt(1 / rate, 0)} min`,
      fmt(set / n, 1),
      `${fmt((100 * alone) / n, 0)}%`,
      fmt(entropy(rel), 2),
      `${fmt(delay / n, 0)} s`,
      `${fmt(delays[Math.floor(0.95 * delays.length)], 0)} s`,
    ]);
  }
  return [
    "## Live questions pool mix (threshold-or-timeout)",
    "",
    `${SIMS} simulated 10-minute lectures per row. Release window ${CONFIG.live.minIntervalSec} s; at least ${CONFIG.live.minTaps} questions per release with a random part kept back; if fewer than ${CONFIG.live.minTaps} are waiting, they go out once the pool has waited ${CONFIG.gate.maxWaitSec} s.`,
    "",
    "- **Anonymity set**: questions released together with, or still waiting beside, the target's question.",
    "- **Went out alone**: the share of runs where the target's question was released by itself (the timeout case). Then its anonymity set is only everyone who could have been typing during the wait.",
    "- **Release entropy**: how uncertain an observer who SAW the student write is about which release carries the question (0 bits = always the next one).",
    "",
    mdTable(["Class", "Mean anonymity set", "Went out alone", "Release entropy (bits)", "Mean added delay", "95th percentile delay"], rows),
    "",
    `In an active class a question practically never goes out alone, and random retention spreads it over several releases. In a quiet class the timeout trades some of that protection for a question that still reaches the vote within about ${Math.round(CONFIG.gate.maxWaitSec / 60)}–${Math.round(CONFIG.gate.maxWaitSec / 60) + 1} minutes; the phone tells the student this before they send.`,
    "",
  ].join("\n");
}

export function run() {
  console.log("Mix entropy");
  save("mix-entropy.md", ["# Mixing (live questions)", "", live()].join("\n"));
}
