/**
 * §13 HE vs MPC (F17, F18) and GC, PSI (F19, F20): time and correctness.
 * These are server-class (Node) numbers; open /lab on a mid-range phone for
 * the phone column (same code, in the browser).
 */
import { benchGarbled, benchPsi, benchTallies } from "../src/lib/eval/bench";
import { fmt, mdTable, save } from "./lib";

export async function run() {
  console.log("HE vs MPC benchmarks");
  const votes = 30;
  const tallies = await benchTallies(votes, 2048);
  const gc = benchGarbled(30);
  const psi = benchPsi(20);
  const md = [
    "# HE vs MPC, GC and PSI (F17–F20)",
    "",
    `Machine: Node ${process.version} on the build machine (${new Date().toISOString().slice(0, 10)}). ${votes} votes of 5 values each (a count + 4 criteria, as in Sealed mode). For phone numbers, open \`/lab\` on the phone: it runs the same code in the browser.`,
    "",
    "## Encrypted tallies",
    "",
    mdTable(
      ["Method", "Key setup (host, once)", "Per vote on the device", "Per vote on the server(s)", "Opening the result", "Bytes per vote", "Correct"],
      tallies.map((r) => [
        r.method,
        r.setupMs === null ? "none" : `${fmt(r.setupMs, 0)} ms`,
        `${fmt(r.deviceMsPerVote, 2)} ms`,
        `${fmt(r.serverMsPerVote, 3)} ms`,
        `${fmt(r.finishMs, 2)} ms`,
        r.bytesPerVote,
        r.correct ? "yes" : "NO",
      ]),
    ),
    "",
    "| | Paillier HE (F17) | Two-server MPC (F18) |",
    "|---|---|---|",
    "| Servers needed | 1 | 2 (non-colluding) |",
    "| Who learns the total | Private-key holder (here: opened with 2 of 3 Shamir shares) | Anyone combining both noisy sums |",
    "| Cost on a phone | Heavier (big-number maths, see above) | Very light |",
    "| Trust assumption | Server doesn't collude with key holder | Servers don't collude with each other |",
    "| Range check on inputs | Not solved; a sanity check discards impossible totals | Not solved; same |",
    "",
    "## Garbled-circuit alert (F19, demo) and section compare (F20)",
    "",
    mdTable(
      ["Protocol", "Time", "Data", "Correct vs plaintext"],
      [
        ["Garbled circuit, 10-bit add + compare, with 10 OTs", `${fmt(gc.msPerRun, 1)} ms per run`, `${gc.tableBytes} bytes of tables`, `${gc.correct}/${gc.runs}`],
        ["DH PSI, 5 vs 5 topics (ristretto255)", `${fmt(psi.msPerSide, 1)} ms per side`, "64 hex chars per point", `${psi.correct}/${psi.runs}`],
      ],
    ),
    "",
    "Exhaustive correctness checks (every 8-bit input pair for the circuit, 100 random set pairs for PSI) are in `tests/unit/mpc.test.ts` and `tests/unit/psi.test.ts`.",
    "",
  ].join("\n");
  save("he-vs-mpc.md", md);
}
