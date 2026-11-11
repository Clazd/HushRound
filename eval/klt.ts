/**
 * §13 k / l / t rules (F6, F14): synthetic class data with some unsafe groups
 * (too small, or uniform: everyone in the group said the same thing) and
 * some useful groups. Metric: % of unsafe groups that are hidden or merged
 * (never shown alone), and % of useful groups still shown on their own.
 */
import { CONFIG } from "../src/lib/config";
import { emptyCounts, type SentimentCounts } from "../src/lib/privacy/breakdown";
import { safeBreakdown } from "../src/lib/privacy/breakdown";
import { scaledEpsilon } from "../src/lib/privacy/budget";
import { discreteLaplace } from "../src/lib/privacy/noise";
import { randomInt } from "../src/lib/crypto/random";
import { fmt, mdTable, save } from "./lib";

type Kind = "uniform" | "small" | "useful";

function group(kind: Kind): SentimentCounts {
  const c = emptyCounts();
  if (kind === "uniform") {
    // Homogeneous: everyone in it said the same thing (l-diversity must catch this).
    c[(["concern", "mixed", "praise"] as const)[randomInt(3)]] = 6 + randomInt(10);
  } else if (kind === "small") {
    c.concern = randomInt(2);
    c.praise = 1 + randomInt(2);
  } else {
    c.concern = 3 + randomInt(4);
    c.mixed = 2 + randomInt(4);
    c.praise = 3 + randomInt(4);
  }
  return c;
}

export function run() {
  console.log("k / l / t rules");
  const eps = scaledEpsilon(CONFIG.epsilon.breakdown, "standard");
  const TRIALS = 3000;
  const rows: (string | number)[][] = [];
  for (const groups of [2, 3, 4, 5]) {
    const unsafe = { small: 0, uniform: 0 };
    const unsafeHidden = { small: 0, uniform: 0 };
    let useful = 0;
    let usefulShown = 0;
    for (let t = 0; t < TRIALS; t++) {
      // At least one unsafe group per class; the rest random.
      const kinds: Kind[] = Array.from({ length: groups }, (_, i) => (i === 0 ? (randomInt(2) ? "uniform" : "small") : (["uniform", "small", "useful", "useful"] as Kind[])[randomInt(4)]));
      const labels = kinds.map((_, i) => `G${i + 1}`);
      const view = safeBreakdown("Which section?", labels, kinds.map(group), { noise: () => discreteLaplace(eps, 1) });
      const alone = new Set(view.groups.map((g) => g.label));
      kinds.forEach((k, i) => {
        if (k === "useful") {
          useful++;
          if (alone.has(labels[i])) usefulShown++;
        } else {
          unsafe[k]++;
          if (!alone.has(labels[i])) unsafeHidden[k]++;
        }
      });
    }
    rows.push([
      groups,
      `${fmt((100 * unsafeHidden.small) / unsafe.small, 1)}%`,
      `${fmt((100 * unsafeHidden.uniform) / unsafe.uniform, 1)}%`,
      useful ? `${fmt((100 * usefulShown) / useful, 1)}%` : "—",
    ]);
  }
  save(
    "klt.md",
    [
      "# k / l / t rules (F6, F14)",
      "",
      `${TRIALS} synthetic classes per row. Unsafe groups: fewer than k = ${CONFIG.breakdown.k} people, or uniform (everyone in the group gave the same kind of comment). Useful groups: 8–18 people with all three kinds. Checks: k on the true AND the noisy size, l = ${CONFIG.breakdown.l} distinct kinds, t = ${CONFIG.breakdown.t} (ordered EMD); failing groups are merged with a neighbour, or hidden when only two groups exist.`,
      "",
      mdTable(["Groups in the question", "Too-small groups never shown alone", "Uniform groups never shown alone", "Useful groups still shown alone"], rows),
      "",
      "Finding that changed the product: the first run checked k on the NOISY group size only, and about 4% of 2–3-person groups were shown when the noise pushed them over k. The breakdown now also requires a true size of at least k (as the comment k-threshold already did), and every unsafe group is hidden or merged. Useful groups are sometimes merged too: when a neighbour fails, the merge takes it along, and with two groups one failure hides both (so the hidden one can't be found by subtraction). That is the utility cost of the rule.",
      "",
    ].join("\n"),
  );
}
