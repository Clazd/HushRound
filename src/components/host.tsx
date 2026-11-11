"use client";

/** Phase 2 projector pieces: Class Voice results, safe breakdown, live board, presenter hand-off. */
import { useState } from "react";
import { CloudFog, Gauge, SkipForward, Users } from "lucide-react";
import { ClassVoiceCard, JoinedCounter, NoiseNote, PrimaryButton, QRPanel, TrustLine, formatClock } from "@/components/ui";
import type { HostView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";
import type { Released } from "@/lib/privacy/release";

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
          {breakdown.fresh ? "Too small or too uniform to show safely." : "Not shown: this session's privacy budget is used up."}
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
              <p className="text-lg text-fg-muted tabular">{bar.map(([k, , l]) => `${l} ~${g.shares[k]}%`).join(" · ")}</p>
            </li>
          ))}
        </ul>
      )}
      {breakdown.hidden && breakdown.groups.length > 0 && <p className="text-xl text-fg-muted">Some groups were too small or too uniform to show safely.</p>}
      <p className="text-lg text-fg-muted">Groups that differ a lot from the class are merged or hidden on purpose: that protects their members.</p>
    </section>
  );
}

// ---------------------------------------------------------------- live board

function Gauge2({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: Released | null; color: string }) {
  return (
    <div className="flex-1 rounded-[var(--radius-card)] bg-surface p-8 elevated" data-testid={`gauge-${label === "I'm lost" ? "lost" : "fast"}`}>
      <p className="flex items-center gap-3 text-[32px] font-semibold" style={{ color }}>
        {icon} {label}
      </p>
      <p className="font-heading text-[96px] font-bold leading-none tabular">{value ? (value.value === null ? "few" : value.display) : "–"}</p>
    </div>
  );
}

export function LiveBoard({ view, now, joinUrl, corner }: { view: HostView; now: number; joinUrl: string; corner: React.ReactNode }) {
  const live = view.live!;
  const latest = live.releases.at(-1) ?? null;
  const latestAlert = live.alerts.at(-1) ?? null;
  const done = live.ended || live.exhausted;
  const updates = live.releases.length + live.alerts.length;
  return (
    <main className="grid min-h-dvh grid-cols-1 gap-8 p-8 lg:grid-cols-[minmax(0,38fr)_minmax(0,62fr)]" data-testid="live-board">
      <QRPanel url={joinUrl} code={view.joinCode} />
      <section className="flex flex-col justify-between gap-8">
        <div className="flex items-start justify-between gap-4">
          <h1 className="font-heading text-[64px] font-bold leading-tight">Live signals</h1>
          {corner}
        </div>
        {live.tally === "alert" ? (
          <div className="rounded-[var(--radius-card)] bg-surface p-8 elevated" data-testid="alert-card">
            <p className="flex items-center gap-3 text-[32px] font-semibold" style={{ color: "var(--tag-confusion)" }}>
              <CloudFog aria-hidden className="size-9" /> Re-explain needed?
            </p>
            <p className="font-heading text-[96px] font-bold leading-none" data-testid="alert-answer">
              {latestAlert === null ? "–" : latestAlert.alert ? "Yes" : "No"}
            </p>
            <p className="mt-3 text-2xl text-fg-muted">
              “Yes” when about {view.settings.alertPercent}% or more of the phones say “I&apos;m lost”. Demo: the two servers compare
              their random shares in a garbled circuit, so no count exists anywhere, only this answer.
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-6">
            <Gauge2 icon={<CloudFog aria-hidden className="size-9" />} label="I'm lost" value={latest?.lost ?? null} color="var(--tag-confusion)" />
            <Gauge2 icon={<Gauge aria-hidden className="size-9" />} label="Too fast" value={latest?.fast ?? null} color="var(--tag-concern)" />
          </div>
        )}
        <div className="space-y-2 text-[32px]">
          <p data-testid="live-next" className="tabular">
            {done
              ? live.ended
                ? "Session ended. No more updates."
                : "Updates finished: the privacy budget for this session is used up."
              : now >= live.nextReleaseAt
                ? live.reporting
                  ? "Next update when at least 3 phones have reported"
                  : "Next update when at least 3 taps have arrived"
                : `Next update in ${formatClock(live.nextReleaseAt - now)}`}
          </p>
          <p className="text-2xl text-fg-muted tabular">
            Update {updates} · {live.releasesLeft} left{live.ldp ? " · large class: answers are scrambled on each phone" : ""}
            {live.tally === "two-server" ? " · counted by two servers; neither saw a single tap" : ""}
          </p>
          {live.failedWindows > 0 && (
            <p className="text-2xl text-fg-muted" data-testid="failed-windows">
              Server B didn&apos;t answer for {live.failedWindows === 1 ? "one update" : "some updates"}; those were skipped.
            </p>
          )}
          <NoiseNote className="!text-xl" />
        </div>
        <div className="flex flex-wrap items-center gap-8">
          <JoinedCounter joined={view.joined} large />
          <TrustLine large />
        </div>
      </section>
    </main>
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
        <TrustLine large />
        {corner}
      </div>
      <section className="mx-auto max-w-4xl space-y-6 rounded-[var(--radius-card)] bg-surface p-12 text-center elevated">
        <h1 className="font-heading text-[64px] font-bold leading-tight">Feedback for {view.round.label ?? `round ${view.round.n}`} is ready</h1>
        <p className="text-[32px] text-fg-muted">
          It goes only to the presenter. Presenter: scan the one-time code on the host&apos;s own device (host menu), not on this screen.
        </p>
        {!averagesFit(view) && (
          <p role="note" className="rounded-[var(--radius-input)] border-l-4 border-accent bg-raised p-4 text-left text-2xl" data-testid="budget-note">
            The privacy budget for this session is used up, so the next presenter&apos;s rating averages will not be shown (their
            comments still will). To get averages for more presenters, close this session and start a new one.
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
