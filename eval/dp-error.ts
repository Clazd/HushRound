/**
 * §13 DP accuracy (F9–F13): simulate classes of 20 / 40 / 100 at several ε.
 * Metric: mean absolute error vs ε, for a count (sensitivity 1) and for a
 * rubric average (scores 1–5, sensitivity 4). Used to justify the defaults.
 */
import { releaseAverage, releaseCount } from "../src/lib/privacy/release";
import { fmt, lineChart, mdTable, save } from "./lib";

const CLASSES = [20, 40, 100];
const EPS = [0.1, 0.25, 0.5, 1, 2];
const TRIALS = 4000;

export function run() {
  console.log("DP error curves");
  const countRows: (string | number)[][] = [];
  const avgRows: (string | number)[][] = [];
  const countSeries = CLASSES.map((n) => ({ name: `${n} students`, points: [] as { x: number; y: number }[] }));
  const avgSeries = CLASSES.map((n) => ({ name: `${n} students`, points: [] as { x: number; y: number }[] }));
  const csv = ["kind,class_size,epsilon,mae,suppressed_share"];
  for (const eps of EPS) {
    const cRow: (string | number)[] = [eps];
    const aRow: (string | number)[] = [eps];
    CLASSES.forEach((n, ci) => {
      // A count of 30% of the class (e.g. "concern" comments or "I'm lost" taps).
      const truth = Math.round(n * 0.3);
      let err = 0;
      let suppressed = 0;
      for (let t = 0; t < TRIALS; t++) {
        const r = releaseCount(truth, { epsilon: eps, k: 5 });
        err += Math.abs(r.noisy - truth);
        if (r.released.value === null) suppressed++;
      }
      const mae = err / TRIALS;
      countSeries[ci].points.push({ x: eps, y: mae });
      cRow.push(`${fmt(mae, 1)} (${fmt((100 * mae) / truth, 0)}%)`);
      csv.push(`count,${n},${eps},${fmt(mae, 3)},${fmt(suppressed / TRIALS, 3)}`);

      // Rubric average: everyone rates; true average ~3.4.
      let aErr = 0;
      for (let t = 0; t < TRIALS; t++) {
        const scores = Array.from({ length: n }, (_, i) => 1 + ((i * 7 + t) % 5));
        const sum = scores.reduce((a, b) => a + b, 0);
        const r = releaseAverage(sum, n, { epsilon: eps, lo: 1, hi: 5 });
        aErr += Math.abs((r.value ?? 0) - sum / n);
      }
      const amae = aErr / TRIALS;
      avgSeries[ci].points.push({ x: eps, y: amae });
      aRow.push(fmt(amae, 2));
      csv.push(`average,${n},${eps},${fmt(amae, 4)},0`);
    });
    countRows.push(cRow);
    avgRows.push(aRow);
  }

  save("dp-error.csv", csv.join("\n") + "\n");
  save(
    "dp-error-count.svg",
    lineChart({
      title: "Noisy count error falls fast as ε grows",
      subtitle: `Mean absolute error of a count of 30% of the class, discrete Laplace, ${TRIALS} trials per point`,
      xLabel: "ε per release (log scale)",
      yLabel: "Mean absolute error (people)",
      series: countSeries,
      logX: true,
    }),
  );
  save(
    "dp-error-average.svg",
    lineChart({
      title: "Rating averages need ε ≥ 0.5 in small classes",
      subtitle: `Mean absolute error of a 1–5 average (sensitivity 4), ${TRIALS} trials per point`,
      xLabel: "ε per criterion (log scale)",
      yLabel: "Mean absolute error (points on 1–5)",
      series: avgSeries,
      logX: true,
    }),
  );
  const md = [
    "# DP accuracy (F9–F13)",
    "",
    `Simulated with the product's own release functions, ${TRIALS} trials per cell.`,
    "",
    "## Count (sensitivity 1): mean absolute error, and as % of the true count (30% of the class)",
    "",
    mdTable(["ε", ...CLASSES.map((n) => `${n} students`)], countRows),
    "",
    "![Count error](dp-error-count.svg)",
    "",
    "## Rubric average (scores 1–5, sensitivity 4): mean absolute error",
    "",
    mdTable(["ε", ...CLASSES.map((n) => `${n} students`)], avgRows),
    "",
    "![Average error](dp-error-average.svg)",
    "",
    "## What this means for the defaults",
    "",
    "- **Tag counts, Class Voice, co-sign, breakdown (ε 0.5 each):** an error of about ±2 people, small next to a 40-person class.",
    "- **Live signals (ε 0.1 per release, the owner's choice of the strongest setting):** about ±10 people, so live numbers are a rough trend in classes under ~100. This is the price of the strongest privacy.",
    "- **Rating averages (ε 0.5 per criterion):** about ±0.2 points in a class of 40, ±0.4 in a class of 20.",
    "",
  ].join("\n");
  save("dp-error.md", md);
}

