"use client";

/**
 * Privacy Lab benchmark (§13 "HE vs MPC: benchmarks on a mid-range phone").
 * Runs the real F17/F18/F19/F20 code in THIS browser. Nothing is sent: the
 * numbers stay on the screen for you to copy into the report.
 */
import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { PrimaryButton, ThemeRoot } from "@/components/ui";
import { benchGarbled, benchPsi, benchTallies, type BenchResult } from "@/lib/eval/bench";

const ms = (v: number) => (v < 10 ? `${v.toFixed(2)} ms` : `${Math.round(v)} ms`);

export default function Lab() {
  const [status, setStatus] = useState<string | null>(null);
  const [tallies, setTallies] = useState<BenchResult[] | null>(null);
  const [extra, setExtra] = useState<{ gc: ReturnType<typeof benchGarbled>; psi: ReturnType<typeof benchPsi> } | null>(null);

  async function run() {
    setTallies(null);
    setExtra(null);
    const t = await benchTallies(10, 2048, setStatus);
    setTallies(t);
    setStatus("Garbled circuit and PSI…");
    await new Promise((r) => setTimeout(r, 0));
    setExtra({ gc: benchGarbled(10), psi: benchPsi(5) });
    setStatus(null);
  }

  return (
    <ThemeRoot theme="day">
      <main className="mx-auto max-w-3xl space-y-8 px-4 py-10">
        <header className="space-y-2">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-fg-muted">
            <FlaskConical aria-hidden className="size-4" /> Privacy Lab
          </p>
          <h1 className="font-heading text-3xl font-bold">How heavy is encrypted counting on this device?</h1>
          <p className="text-fg-muted">
            Runs the real Paillier (F17), two-server (F18), garbled-circuit (F19) and PSI (F20) code here, in this browser, on test
            values. Nothing is sent anywhere. Open this page on a mid-range phone for the report&apos;s phone column.
          </p>
        </header>
        <PrimaryButton onClick={run} disabled={status !== null} data-testid="run-bench">
          {status ? "Running…" : "Run the benchmark"}
        </PrimaryButton>
        {status && (
          <p role="status" className="text-fg-muted">
            {status}
          </p>
        )}
        {tallies && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm" data-testid="bench-table">
              <thead className="text-fg-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">Method</th>
                  <th className="py-2 pr-3 font-medium">Key setup</th>
                  <th className="py-2 pr-3 font-medium">Per vote, this device</th>
                  <th className="py-2 pr-3 font-medium">Per vote, server</th>
                  <th className="py-2 pr-3 font-medium">Bytes per vote</th>
                  <th className="py-2 font-medium">Correct</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {tallies.map((r) => (
                  <tr key={r.method} className="border-t border-line">
                    <td className="py-2 pr-3">{r.method}</td>
                    <td className="py-2 pr-3">{r.setupMs === null ? "none" : ms(r.setupMs)}</td>
                    <td className="py-2 pr-3">{ms(r.deviceMsPerVote)}</td>
                    <td className="py-2 pr-3">{ms(r.serverMsPerVote)}</td>
                    <td className="py-2 pr-3">{r.bytesPerVote}</td>
                    <td className="py-2">{r.correct ? "yes" : "no"}</td>
                  </tr>
                ))}
                {extra && (
                  <>
                    <tr className="border-t border-line">
                      <td className="py-2 pr-3">Garbled circuit alert, 10-bit (F19, demo)</td>
                      <td className="py-2 pr-3">none</td>
                      <td className="py-2 pr-3" colSpan={2}>
                        {ms(extra.gc.msPerRun)} per run (both servers)
                      </td>
                      <td className="py-2 pr-3">{extra.gc.tableBytes}</td>
                      <td className="py-2">
                        {extra.gc.correct}/{extra.gc.runs}
                      </td>
                    </tr>
                    <tr className="border-t border-line">
                      <td className="py-2 pr-3">Section compare, 5 vs 5 (F20)</td>
                      <td className="py-2 pr-3">none</td>
                      <td className="py-2 pr-3" colSpan={2}>
                        {ms(extra.psi.msPerSide)} per side
                      </td>
                      <td className="py-2 pr-3">32 per point</td>
                      <td className="py-2">
                        {extra.psi.correct}/{extra.psi.runs}
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </ThemeRoot>
  );
}
