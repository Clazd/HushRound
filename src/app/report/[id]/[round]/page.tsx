"use client";

/** F12: the presenter's own report, opened once from the one-time QR. Kept only in this page's memory. */
import { use, useEffect, useRef, useState } from "react";
import { NoiseNote, Starfield, TagChip, ThemeRoot, TrustLine } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { PresenterReport } from "@/lib/session/model";

const LABELS: Record<string, string> = { clarity: "Clarity", content: "Content", slides: "Slides", delivery: "Delivery" };

export default function ReportPage({ params }: { params: Promise<{ id: string; round: string }> }) {
  const { id, round } = use(params);
  const [report, setReport] = useState<PresenterReport | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "used">("loading");
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return; // the token works once: never ask twice
    asked.current = true;
    // The token is in the fragment, which is never sent to the server by the browser itself.
    const token = window.location.hash.match(/t=([A-Za-z0-9_-]+)/)?.[1] ?? "";
    history.replaceState(null, "", window.location.pathname);
    api<{ report: PresenterReport }>(`/api/sessions/${id}/report`, { method: "POST", body: { round: Number(round), token } }).then((res) => {
      if (res.ok) {
        setReport(res.data.report);
        setState("ok");
      } else setState("used");
    });
  }, [id, round]);

  return (
    <ThemeRoot theme="night" className="relative">
      <Starfield />
      <main className="relative mx-auto max-w-md space-y-6 px-4 py-6">
        <TrustLine />
        {state === "loading" && <p className="text-fg-muted">Opening your report…</p>}
        {state === "used" && (
          <section className="space-y-2" data-testid="report-used">
            <h1 className="font-heading text-3xl font-bold">This link can&apos;t be opened</h1>
            <p className="text-fg-muted">Report links work once. If you haven&apos;t seen your report, ask the host.</p>
          </section>
        )}
        {state === "ok" && report && (
          <section className="space-y-6" data-testid="report">
            <header>
              <p className="text-sm text-fg-muted">Feedback for</p>
              <h1 className="font-heading text-3xl font-bold">{report.label ?? `Round ${report.round}`}</h1>
              <p className="mt-1 text-sm text-accent-text">Keep this page open or take a screenshot: this link works only once.</p>
            </header>
            {report.averages ? (
              <div className="grid grid-cols-2 gap-3">
                {Object.entries(report.averages).map(([name, avg]) => (
                  <div key={name} className="rounded-[var(--radius-card)] bg-surface p-4" data-testid="average">
                    <p className="text-sm text-fg-muted">{LABELS[name] ?? name}</p>
                    <p className="font-heading text-3xl font-bold tabular">
                      {avg.display} <span className="text-base font-medium text-fg-muted">/ 5</span>
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-[var(--radius-card)] bg-surface p-4 text-fg-muted">
                {report.averagesFrozen
                  ? "Averages are not shown: this session's privacy budget is used up. Your host can start a new session for the next presenters."
                  : `Fewer than ${report.minRaters ?? report.k} people rated, so averages would be mostly noise and are not shown.`}
              </p>
            )}
            <NoiseNote />
            <div className="space-y-3">
              <h2 className="font-heading text-xl font-semibold">Comments</h2>
              {report.comments ? (
                report.comments.map((c, i) => (
                  <article key={i} className="space-y-2 rounded-[var(--radius-card)] bg-surface p-4" data-testid="report-comment">
                    {c.bullets.map((b, j) => (
                      <p key={j}>{b}</p>
                    ))}
                    <TagChip tag={c.tag} />
                  </article>
                ))
              ) : (
                <p className="text-fg-muted">Not enough comments to show them without risking anonymity.</p>
              )}
            </div>
          </section>
        )}
      </main>
    </ThemeRoot>
  );
}
