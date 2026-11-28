/**
 * §13 Class Gate accuracy (F21): how reliably the noisy vote approves the
 * questions the class wants, and how close the shown "~N% agree" is.
 *
 * Uses the product's own Sparse Vector test (one fresh run per decision, as
 * in the app) and release function, at the ε the app spends for each class
 * size: 1.0 per decision under 60 students, 0.5 from 60 up.
 */
import { CONFIG } from "../src/lib/config";
import { releasePercent } from "../src/lib/privacy/release";
import { aboveThreshold, startRun } from "../src/lib/privacy/svt";
import { fmt, lineChart, mdTable, save } from "./lib";

const VOTERS = [20, 30, 60, 100];
const SHARES = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const TRIALS = 4000;

const decisionEps = (voters: number) =>
  voters < CONFIG.gate.smallClassBelow ? CONFIG.epsilon.gateDecisionSmall : CONFIG.epsilon.gateDecision;

/** Share of runs in which a question with this true agreement is approved. */
function approvalRate(voters: number, share: number): number {
  const agree = Math.round(voters * share);
  const tau = CONFIG.gate.questionTau;
  let yes = 0;
  for (let t = 0; t < TRIALS; t++) {
    // The app opens a fresh run for each decision (its ε is spent up front).
    const run = startRun(decisionEps(voters));
    if (voters >= CONFIG.defaultK && aboveThreshold(run, agree - tau * voters)) yes++;
  }
  return yes / TRIALS;
}

/** Mean absolute error of the shown "~N% agree", in percentage points. */
function percentError(voters: number, share: number): number {
  const agree = Math.round(voters * share);
  const truth = (100 * agree) / voters;
  let err = 0;
  let n = 0;
  for (let t = 0; t < TRIALS; t++) {
    const r = releasePercent(agree, voters, CONFIG.epsilon.gatePercent, CONFIG.defaultK);
    if (r.value === null) continue;
    err += Math.abs(r.value - truth);
    n++;
  }
  return n ? err / n : Number.NaN;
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
      csv.push(`${v},${decisionEps(v)},${share},${fmt(rate, 4)}`);
    });
    rows.push(row);
  }
  const pctRows = VOTERS.map((v) => [v, ...[0.3, 0.5, 0.7].map((s) => `±${fmt(percentError(v, s), 1)}`)]);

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
      `Simulated with the product's own Sparse Vector test and release function, ${TRIALS} trials per cell. ε per decision is what the app spends: ${CONFIG.epsilon.gateDecisionSmall} under ${CONFIG.gate.smallClassBelow} students, ${CONFIG.epsilon.gateDecision} from ${CONFIG.gate.smallClassBelow} up (Standard level).`,
      "",
      `## How often a question is approved (threshold: ${CONFIG.gate.questionTau * 100}% of voters agree)`,
      "",
      mdTable(["True agreement", ...VOTERS.map((v) => `${v} voters (ε ${decisionEps(v)})`)], rows),
      "",
      "![Approval rate](gate-approval.svg)",
      "",
      `## Error of the shown "~N% agree" (ε ${CONFIG.epsilon.gatePercent}), in percentage points`,
      "",
      mdTable(["Voters", "30% agree", "50% agree", "70% agree"], pctRows),
      "",
      "## What this means",
      "",
      "- From about 30 voters, questions far from the threshold (20% or 80% agree) go the right way in roughly 9 runs out of 10 or better, and from 100 voters almost always. Questions near 50% are close to a coin flip, by design: a single vote must not decide the outcome.",
      "- With 20 voters, roughly 1 decision in 10 goes the wrong way even far from the threshold. Small classes already get twice the ε per decision (fewer approved questions per session: about 3 instead of 5); this is the remaining cost of protecting each voter.",
      "- The \"~N% agree\" is a rough guide (rounded to 5%), never an exact count: about ±25 points with 20 voters, under ±10 with 100.",
      "",
    ].join("\n"),
  );
}
