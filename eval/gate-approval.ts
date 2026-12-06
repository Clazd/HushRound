/**
 * §13 Class Gate accuracy (F21): how reliably the noisy vote approves the
 * questions the class wants. Approved questions are shown without a number,
 * so the decision is the only thing released.
 *
 * Uses the product's own approval query and Sparse Vector test (one fresh
 * run per decision, as in the app), at the ε the app
 * spends: one value for every class size.
 */
import { CONFIG } from "../src/lib/config";
import { aboveThreshold, startRun } from "../src/lib/privacy/svt";
import { approvalQuery } from "../src/lib/session/gate";
import { fmt, lineChart, mdTable, save } from "./lib";

const VOTERS = [20, 30, 60, 100];
const SHARES = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const TRIALS = 4000;

const EPS = CONFIG.epsilon.gateDecision;

/** Share of runs in which a question with this true agreement is approved. */
function approvalRate(voters: number, share: number): number {
  const agree = Math.round(voters * share);
  const tau = CONFIG.gate.questionTau;
  let yes = 0;
  for (let t = 0; t < TRIALS; t++) {
    // The app opens a fresh run for each decision (its ε is spent up front).
    const run = startRun(EPS);
    if (aboveThreshold(run, approvalQuery(agree, voters, tau))) yes++;
  }
  return yes / TRIALS;
}

/**
 * One-vote attack: the professor knows every other vote and sees whether the
 * question was approved, then guesses the target's vote (agree or not, 50/50
 * beforehand). The best guess is right with probability 1/2 + d/2, where d is
 * the largest change one vote makes to the approval chance. With a live
 * counter (no noise) d = 1, so the vote is always learned.
 */
const ATTACK_TRIALS = 40000;
function oneVoteAttack(voters: number) {
  const tau = CONFIG.gate.questionTau;
  const rateOf = (agree: number) => {
    let yes = 0;
    for (let t = 0; t < ATTACK_TRIALS; t++) if (aboveThreshold(startRun(EPS), approvalQuery(agree, voters, tau))) yes++;
    return yes / ATTACK_TRIALS;
  };
  let d = 0;
  let prev = rateOf(0);
  for (let a = 1; a <= voters; a++) {
    const r = rateOf(a);
    d = Math.max(d, r - prev);
    prev = r;
  }
  return { d, guess: 0.5 + d / 2 };
}

export function run() {
  console.log("Class Gate approval");
  const csv = ["voters,epsilon,true_agree_share,approval_rate"];
  const rows: (string | number)[][] = [];
  const series = VOTERS.map((v) => ({ name: `${v} voters`, points: [] as { x: number; y: number }[] }));
  for (const share of SHARES) {
    const row: (string | number)[] = [`${Math.round(share * 100)}%`];
    VOTERS.forEach((v, i) => {
      const rate = approvalRate(v, share);
      series[i].points.push({ x: share * 100, y: rate * 100 });
      row.push(`${fmt(rate * 100, 0)}%`);
      csv.push(`${v},${EPS},${share},${fmt(rate, 4)}`);
    });
    rows.push(row);
  }

  const attackRows = VOTERS.slice(0, 3).map((v) => {
    const { d, guess } = oneVoteAttack(v);
    return [`${v} voters`, `${fmt(d * 100, 1)} points`, `${fmt(guess * 100, 0)}%`, "100%"];
  });

  save("gate-approval.csv", csv.join("\n") + "\n");
  save(
    "gate-approval.svg",
    lineChart({
      title: "More voters, sharper decisions",
      subtitle: `Share of runs approved vs true agreement among voters (threshold ${CONFIG.gate.questionTau * 100}%), ${TRIALS} trials per point`,
      xLabel: "True agreement among voters (%)",
      yLabel: "Approved (% of runs)",
      series: series.slice(0, 3),
    }),
  );
  save(
    "gate-approval.md",
    [
      "# Class Gate accuracy (F21)",
      "",
      `Simulated with the product's own approval query q = min(agree − τ·voters, voters − k), Sparse Vector test, ${TRIALS} trials per cell. ε = ${EPS} per decision, k = ${CONFIG.k}.`,
      "",
      `## How often a question is approved (threshold: ${CONFIG.gate.questionTau * 100}% of voters agree)`,
      "",
      mdTable(["True agreement", ...VOTERS.map((v) => `${v} voters`)], rows),
      "",
      "![Approval rate](gate-approval.svg)",
      "",
      "## Vote privacy: can one vote be learned?",
      "",
      `The professor knows every other vote, sees only approved or not, and guesses one student's vote. The best guess is right 1/2 + d/2 of the time, where d is the largest change one vote makes to the approval chance (worst case over all counts, ${ATTACK_TRIALS} trials per count). 50% is a coin flip. With a live counter the vote is always learned.`,
      "",
      mdTable(["Class", "Largest change from one vote (d)", "Guess right, HamsRound", "Guess right, live counter"], attackRows),
      "",
      "## What this means",
      "",
      "- From about 30 voters, questions far from the threshold (20% or 80% agree) go the right way in roughly 9 runs out of 10 or better, and from 100 voters almost always. Questions near 50% are close to a coin flip, by design: a single vote must not decide the outcome.",
      `- With 20 voters, roughly 1 decision in 10 goes the wrong way even far from the threshold. This is the cost of protecting each voter at ε = ${EPS}; a larger ε would be more accurate but protect less (lecture 12: smaller ε → more noise → stronger privacy).`,
      "",
    ].join("\n"),
  );
}
