"use client";

/** Projector pieces: Class Voice results, safe breakdown, presenter hand-off. */
import { useState } from "react";
import { SkipForward, Users } from "lucide-react";
import { ClassVoiceCard, PrimaryButton, formatClock } from "@/components/ui";
import { Wordmark } from "@/components/Logo";
import type { HostView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";

type Batch = NonNullable<HostView["batch"]>;

// ---------------------------------------------------------------- F7 + F13

export function ClassVoiceSection({ batch, cosignEndsAt, now }: { batch: Batch; cosignEndsAt: number | null; now: number }) {
  if (batch.voice.length === 0) return null;
  return (
    <section aria-label="Class Voice" className="space-y-4" data-testid="class-voice">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 className="font-heading text-[40px] font-bold leading-tight">Class Voice</h2>
        <p className="text-2xl text-fg-muted" data-testid="cosign-status">
          {batch.cosign
            ? "Agreement counts are in."
            : cosignEndsAt !== null
              ? `Students can tap “I agree” on their phones: ${formatClock(cosignEndsAt - now)} left`
              : ""}
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {batch.voice.map((v, i) => (
          <div key={i} data-testid="voice-card">
            <ClassVoiceCard statement={v.statement} tag={v.tag} count={v.count} large />
            {batch.cosign && (
              <p className="mt-2 flex items-center gap-2 pl-2 text-2xl text-fg-muted tabular" data-testid="cosign-count">
                <Users aria-hidden className="size-6" /> {batch.cosign[i].display} agree
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- F14

export function BreakdownCard({ breakdown }: { breakdown: NonNullable<Batch["breakdown"]> }) {
  const bar: [keyof (typeof breakdown.groups)[number]["shares"], string, string][] = [
    ["praise", "var(--tag-praise)", "Praise"],
    ["mixed", "var(--tag-mixed)", "Mixed"],
    ["concern", "var(--tag-concern)", "Concern"],
  ];
  return (
    <section aria-label="Breakdown" className="space-y-4 rounded-[var(--radius-card)] bg-surface p-6 elevated" data-testid="breakdown">
      <h2 className="font-heading text-[32px] font-bold leading-tight">{breakdown.question}</h2>
      {breakdown.groups.length === 0 ? (
        <p className="text-2xl text-fg-muted" data-testid="breakdown-hidden">
          {breakdown.fresh ? "Not shown, so no one can be singled out." : "Not shown: this session has reached its limit."}
        </p>
      ) : (
        <ul className="space-y-4">
          {breakdown.groups.map((g) => (
            <li key={g.label} className="space-y-1" data-testid="breakdown-group">
              <p className="flex items-baseline justify-between text-2xl">
                <span className="font-semibold">{g.label}</span>
                <span className="tabular text-fg-muted">{g.size.display}</span>
              </p>
              <div className="flex h-6 overflow-hidden rounded-full bg-raised" role="img" aria-label={bar.map(([k, , l]) => `${l} ${g.shares[k]}%`).join(", ")}>
                {bar.map(([k, color]) => (
                  <span key={k} style={{ width: `${g.shares[k]}%`, background: color }} />
                ))}
              </div>
              <p className="flex flex-wrap gap-x-6 text-lg text-fg-muted tabular">
                {bar.map(([k, , l]) => (
                  <span key={k}>
                    {l} ~{g.shares[k]}%
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ul>
      )}
      {breakdown.hidden && breakdown.groups.length > 0 && <p className="text-xl text-fg-muted">Some groups are hidden so no one can be singled out.</p>}
      <p className="text-lg text-fg-muted">Groups that differ a lot from the class are merged or hidden on purpose: that protects their members.</p>
    </section>
  );
}

// ---------------------------------------------------------------- presentations

/** Is there enough privacy budget left for one more presenter's rating averages? */
function averagesFit(view: HostView): boolean {
  const need = CONFIG.epsilon.rubricCriterion * CONFIG.rubric.length * (view.settings.privacyLevel === "high" ? 0.5 : 1);
  return view.budget.remaining + 1e-9 >= need;
}

export function PresenterHandOff({ view, busy, onNext, corner }: { view: HostView; busy: boolean; onNext: (label: string) => void; corner: React.ReactNode }) {
  const [label, setLabel] = useState("");
  return (
    <main className="space-y-10 px-10 py-8" data-testid="presenter-done">
      <div className="flex items-center justify-between">
        <Wordmark size={48} />
        {corner}
      </div>
      <section className="mx-auto max-w-4xl space-y-6 rounded-[var(--radius-card)] bg-surface p-12 text-center elevated">
        <h1 className="font-heading text-[64px] font-bold leading-tight">Feedback for {view.round.label ?? `round ${view.round.n}`} is ready</h1>
        <p className="text-[32px] text-fg-muted">
          Only the presenter sees it. Presenter: scan the code in the host menu on the host&apos;s own device.
        </p>
        {!averagesFit(view) && (
          <p role="note" className="rounded-[var(--radius-input)] border-l-4 border-accent bg-raised p-4 text-left text-2xl" data-testid="budget-note">
            The next presenter will get comments but no rating averages. For averages, start a new session.
          </p>
        )}
        <form
          className="mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-4 pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            onNext(label);
          }}
        >
          <label className="flex-1">
            <span className="sr-only">Next presenter</span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={60}
              placeholder={`Presenter ${view.round.n + 1}`}
              className="min-h-14 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4 text-2xl"
              data-testid="next-label"
            />
          </label>
          <PrimaryButton size="lg" type="submit" disabled={busy} data-testid="next-round">
            <SkipForward aria-hidden className="size-5" /> Next presenter
          </PrimaryButton>
        </form>
      </section>
    </main>
  );
}
