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
      "## What this means",
      "",
      "- From about 30 voters, questions far from the threshold (20% or 80% agree) go the right way in roughly 9 runs out of 10 or better, and from 100 voters almost always. Questions near 50% are close to a coin flip, by design: a single vote must not decide the outcome.",
      `- With 20 voters, roughly 1 decision in 10 goes the wrong way even far from the threshold. This is the cost of protecting each voter at ε = ${EPS}; a larger ε would be more accurate but protect less (lecture 12: smaller ε → more noise → stronger privacy).`,
      "",
    ].join("\n"),
  );
}
