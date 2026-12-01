"use client";

/**
 * Class Gate screens (F21): S10 Ask + S11 Vote (phone, Night) and the
 * projector (Day): the round's stage (Ask → Vote → On screen), what to do now,
 * and the approved questions. The projector only ever receives
 * approved items, so it can't show anything else.
 */
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Flag, House, KeyRound, Lock, Megaphone, MessageCircleQuestion, Play, Power, Sparkles, Square, ThumbsDown, ThumbsUp, Trash2, X } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { CommentBox, FlagBanner, formatClock, HomeLink, JoinedCounter, PrimaryButton, PrivacyCheckCard, QRPanel, SecondaryButton, ProjectorStage } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { HostView, RewriteResponse, StudentView } from "@/lib/client/types";
import type { HostAction } from "@/lib/session/service";
import { CONFIG } from "@/lib/config";

type Headers = () => Record<string, string>;
type Vote = "a" | "d" | "s";

// ---------------------------------------------------------------- phone

function VoteButtons({ value, onVote, skip = true }: { value: Vote | undefined; onVote: (v: Vote) => void; skip?: boolean }) {
  const btn = (v: Vote, label: string, Icon: typeof Check) => (
    <button
      type="button"
      aria-pressed={value === v}
      onClick={() => onVote(v)}
      className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-button)] border px-3 font-semibold ${
        value === v ? "border-accent bg-accent text-on-accent" : "border-line-strong"
      }`}
      data-testid={`vote-${v}`}
    >
      <Icon aria-hidden className="size-4" /> {label}
    </button>
  );
  return (
    <div className="flex gap-2">
      {btn("a", "Agree", ThumbsUp)}
      {btn("d", "Disagree", ThumbsDown)}
      {skip && btn("s", "Skip", X)}
    </div>
  );
}

export function GateStudent({ id, view, headers, now }: { id: string; view: StudentView; headers: Headers; now: number }) {
  const g = view.gate;
  const [mine, setMine] = useState<Record<string, Vote>>({});
  const votes = { ...g.myVotes, ...mine };
  const [draft, setDraft] = useState("");
  const [stage, setStage] = useState<"write" | "checking" | "check" | "sending">("write");
  const [check, setCheck] = useState<RewriteResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function castVote(item: string, v: Vote) {
    setMine((m) => ({ ...m, [item]: v }));
    // Same size for every vote: 16-character id and a 1-letter choice.
    const res = await api(`/api/sessions/${id}/gate`, { method: "POST", headers: headers(), body: { action: "vote", item, v } });
    if (!res.ok) setError(res.error);
  }

  async function runCheck() {
    setError(null);
    setNotice(null);
    setStage("checking");
    const res = await api<RewriteResponse>(`/api/sessions/${id}/gate`, { method: "POST", headers: headers(), body: { action: "check", text: draft } });
    if (res.ok) {
      setCheck(res.data);
      setStage("check");
    } else {
      // An insult is dropped right here; only this phone is told.
      if (res.status === 422) setDraft("");
      setError(res.error);
      setStage("write");
    }
  }

  async function generic(flagIndex: number) {
    if (!check) return;
    const res = await api<RewriteResponse>(`/api/sessions/${id}/generalize`, {
      method: "POST",
      headers: headers(),
      body: { preview: check.preview, previewSig: check.previewSig, flagIndex },
    });
    if (res.ok) setCheck(res.data);
    else setError(res.error);
  }

  async function send() {
    if (!check) return;
    setStage("sending");
    const res = await api(`/api/sessions/${id}/gate`, {
      method: "POST",
      headers: headers(),
      body: { action: "ask", item: { bullets: check.preview.bullets, tag: check.preview.tag }, sig: check.itemSig },
    });
    setStage("write");
    if (res.ok) {
      setDraft("");
      setCheck(null);
      setNotice("Sent. It waits with the other questions and goes to the class with them when the professor starts the next vote.");
    } else setError(res.error);
  }

  if (g.ended) {
    return (
      <section className="space-y-3 text-center" data-testid="live-finished">
        <h1 className="font-heading text-3xl font-bold">This session has ended</h1>
        <p className="text-fg-muted">Thanks for your questions and votes.</p>
        <HomeLink className="mt-4" />
      </section>
    );
  }

  const share = g.agreeShare >= 0.5 ? "about half" : "about a third of";
  if (g.limitReached) {
    return (
      <div className="space-y-8" data-testid="gate">
        <p role="status" className="rounded-[var(--radius-input)] border-l-4 border-accent bg-surface p-4" data-testid="gate-limit">
          The big screen is full for this session, so no new questions can be asked. A new session is needed for more.
        </p>
        <OnScreen approved={g.approved} />
      </div>
    );
  }

  const questions = g.open;
  return (
    <div className="space-y-8" data-testid="gate">
      <section className="space-y-3" aria-labelledby="class-questions">
        <h2 id="class-questions" className="flex items-center gap-2 font-heading text-xl font-bold">
          <MessageCircleQuestion aria-hidden className="size-5" /> Questions from the class
        </h2>
        {g.phase === "vote" && g.voteEndsAt && (
          <p className="tabular text-fg-muted" data-testid="vote-clock">
            Vote now: {formatClock(g.voteEndsAt - now)} left
          </p>
        )}
        {questions.length === 0 ? (
          <p className="text-fg-muted" data-testid="no-questions">
            No vote right now. The professor starts one when the class has asked.
          </p>
        ) : (
          questions.map((q) => (
            <article key={q.id} className="space-y-3 rounded-[var(--radius-card)] bg-surface p-4" data-testid="class-question">
              {q.bullets.map((b, i) => (
                <p key={i} className="text-lg">
                  {b}
                </p>
              ))}
              <VoteButtons value={votes[q.id]} onVote={(v) => castVote(q.id, v)} />
            </article>
          ))
        )}
        <p className="text-xs text-fg-muted" data-testid="gate-rule">
          If {share} the voters agree, it goes on the big screen. Otherwise it is deleted and nobody else sees it.
        </p>
      </section>

      {g.askClosed ? (
        <p role="status" className="rounded-[var(--radius-input)] border-l-4 border-accent bg-surface p-4" data-testid="gate-ask-closed">
          The professor has stopped new questions. You can still vote on the ones already asked.
        </p>
      ) : (
        <section className="space-y-3" aria-label="Ask a question">
          {stage === "check" && check ? (
            <div className="space-y-4" data-testid="gate-check">
              <h3 className="font-heading text-lg font-bold">Check your question</h3>
              <PrivacyCheckCard original={draft} bullets={check.preview.bullets} />
              {check.preview.flags.map((f, i) =>
                f.kind === "quasi" ? (
                  <FlagBanner key={i} phrase={f.phrase} reason={f.reason} onGeneric={() => generic(i)} onEdit={() => setStage("write")} />
                ) : (
                  <FlagBanner key={i} phrase={f.phrase} reason={f.reason} removed />
                ),
              )}
              <div className="grid grid-cols-2 gap-3">
                <PrimaryButton onClick={send} data-testid="gate-send">
                  Send to the pool
                </PrimaryButton>
                <SecondaryButton onClick={() => setStage("write")}>Edit</SecondaryButton>
              </div>
              <p className="text-xs text-fg-muted">
                Questions wait and go to the class together when the professor starts a vote, so nobody can tell which one is yours. A vote needs at
                least {CONFIG.mix.b} questions, so yours never goes out alone.
              </p>
            </div>
          ) : (
            <>
              <CommentBox label="Ask a question" value={draft} onChange={setDraft} maxLength={CONFIG.maxInputChars} />
              <PrimaryButton full onClick={runCheck} disabled={!draft.trim() || stage !== "write"} data-testid="gate-check-privacy">
                {stage === "checking" ? "Checking privacy…" : stage === "sending" ? "Sending…" : "Check privacy"}
              </PrimaryButton>
            </>
          )}
          {notice && (
            <p role="status" className="text-fg-muted" data-testid="gate-waiting">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="text-tag-concern" data-testid="gate-error">
              {error}
            </p>
          )}
          <p className="text-xs text-fg-muted">Your words are reworded so your writing style stays private.</p>
        </section>
      )}

      <OnScreen approved={g.approved} />
    </div>
  );
}

/** The same list the big screen shows, so students can see what passed without looking up. */
function OnScreen({ approved }: { approved: StudentView["gate"]["approved"] }) {
  if (approved.length === 0) return null;
  return (
    <section className="space-y-3" aria-labelledby="on-screen" data-testid="on-screen">
      <h2 id="on-screen" className="flex items-center gap-2 font-heading text-xl font-bold">
        <Megaphone aria-hidden className="size-5" /> On the big screen
      </h2>
      {[...approved].reverse().map((a) => (
        <article key={a.id} className="rounded-[var(--radius-card)] bg-surface p-4">
          {a.bullets.map((b, i) => (
            <p key={i}>{b}</p>
          ))}
        </article>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------- projector

type Stage = "ask" | "vote" | "results" | "full" | "ended";
type Action = HostAction["action"];

/** How long the round's results stay as step 3 before the next round shows (unless the professor moves on). */
const RESULT_MS = 25_000;

const STEPS = [
  { key: "ask", label: "Ask", icon: MessageCircleQuestion },
  { key: "vote", label: "Vote", icon: ThumbsUp },
  { key: "results", label: "On screen", icon: Megaphone },
] as const;

/** Sizes that follow the screen, for a projector. */
const T_SMALL = "text-[clamp(0.9rem,1.8vmin,1.2rem)]";
const T_BODY = "text-[clamp(1rem,2.4vmin,1.6rem)]";
const T_TITLE = "font-heading font-bold leading-[1.05] text-[clamp(1.6rem,5.2vmin,3.5rem)]";

/**
 * After a vote ends: the questions it approved. Shown as step 3 ("On screen")
 * until the professor taps Next round or it times out. Only approved items are
 * ever compared, so this shows nothing the board doesn't already show.
 */
function useRoundResult(g: HostView["gate"]) {
  const prev = useRef<{ round: number; phase: string; ids: string[] } | null>(null);
  const [result, setResult] = useState<{ round: number; newIds: string[]; until: number } | null>(null);
  useEffect(() => {
    const p = prev.current;
    if (p && p.phase === "vote" && g.phase === "collect" && g.round > p.round) {
      setResult({ round: p.round, newIds: g.approved.map((a) => a.id).filter((id) => !p.ids.includes(id)), until: Date.now() + RESULT_MS });
    } else if (g.phase === "vote" || g.ended) {
      setResult(null);
    }
    prev.current = { round: g.round, phase: g.phase, ids: g.approved.map((a) => a.id) };
  }, [g]);
  const live = result && Date.now() < result.until ? result : null;
  return [live, () => setResult(null)] as const;
}

export function GateBoard({
  view,
  joinUrl,
  now,
  busy = false,
  offline = false,
  error = null,
  onAction,
  onHostMenu,
  onClose,
}: {
  view: HostView;
  joinUrl: string;
  now: number;
  busy?: boolean;
  offline?: boolean;
  error?: string | null;
  onAction: (a: Action) => void;
  onHostMenu: () => void;
  onClose: () => void;
}) {
  const g = view.gate;
  const [result, dismiss] = useRoundResult(g);
  const stage: Stage = g.ended ? "ended" : result ? "results" : g.limitReached ? "full" : g.phase === "vote" ? "vote" : "ask";
  // While joining is closed there is no code at all, so the QR column goes away.
  const qr = view.joinOpen && view.joinCode && !g.ended ? <QRPanel url={joinUrl} code={view.joinCode} /> : null;
  const live = !g.ended && !g.limitReached;

  return (
    <>
      <Backdrop />
      <ProjectorStage qr={qr} qrShare={34} testId="gate-board">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-[1.6vmin]">
            <span className="flex items-center gap-2">
              <LogoMark size={36} />
              <span className="font-heading text-[clamp(1.2rem,2.8vmin,1.9rem)] font-bold">HamsRound</span>
            </span>
            {(stage === "ask" || stage === "vote" || stage === "results") && (
              <span className={`rounded-full bg-fg px-3 py-1 font-heading font-bold text-bg ${T_SMALL}`} data-testid="round">
                Round {stage === "results" && result ? result.round : g.round}
              </span>
            )}
            <span className="rounded-full bg-surface px-3 py-1 elevated">
              <JoinedCounter joined={view.joined} />
            </span>
            {offline && <span className={`rounded-full bg-raised px-3 py-1 text-fg-muted ${T_SMALL}`}>Offline · retrying…</span>}
          </div>
          <nav className="flex items-center gap-1" aria-label="Host links">
            <button type="button" className={GHOST} onClick={onHostMenu} title="Opens on your own screen, not the projector" data-testid="open-host-menu">
              <KeyRound aria-hidden className="size-[1em]" /> Host menu
            </button>
            <Link href="/" className={GHOST} data-testid="home">
              <House aria-hidden className="size-[1em]" /> Home
            </Link>
          </nav>
        </header>

        <StageBar stage={stage} />

        <NowCard stage={stage} view={view} now={now} busy={busy} error={error} result={result} onAction={onAction} onNext={dismiss} />

        <Slots approved={g.approved} max={g.maxApprovals} newIds={result?.newIds ?? []} />

        {!g.ended && (
          <footer className={`flex flex-wrap items-center gap-x-[2vmin] gap-y-2 rounded-[var(--radius-card)] bg-surface px-[1.6vmin] py-[1vmin] elevated ${T_SMALL}`} aria-label="Session controls">
            <Switch on={view.joinOpen} label="Students can join" onClick={() => onAction(view.joinOpen ? "close-join" : "open-join")} disabled={busy} testId="toggle-join" />
            {live && (
              <Switch on={!g.askClosed} label="New questions" onClick={() => onAction(g.askClosed ? "open-ask" : "close-ask")} disabled={busy} testId="toggle-ask" />
            )}
            <span className="flex-1" />
            <button type="button" className={GHOST} onClick={() => onAction("end")} disabled={busy} data-testid="end-early">
              <Power aria-hidden className="size-[1em]" /> End session
            </button>
            <button type="button" className={`${GHOST} text-tag-concern hover:text-tag-concern`} onClick={onClose} data-testid="host-close">
              <Trash2 aria-hidden className="size-[1em]" /> Close &amp; delete
            </button>
          </footer>
        )}
        {g.ended && (
          <footer className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" className={`${GHOST} text-tag-concern hover:text-tag-concern`} onClick={onClose} data-testid="host-close">
              <Trash2 aria-hidden className="size-[1em]" /> Close &amp; delete
            </button>
          </footer>
        )}
      </ProjectorStage>
    </>
  );
}

const GHOST = `inline-flex min-h-[max(2.5rem,4.6vmin)] items-center gap-2 rounded-[var(--radius-button)] px-[1.4vmin] font-medium text-fg-muted transition-colors hover:bg-raised hover:text-fg disabled:opacity-50 ${T_SMALL}`;

/** Soft glows and a dot grid, so the board isn't a blank sheet. Decoration only. */
function Backdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0"
      style={{
        background:
          "radial-gradient(60vmax 40vmax at 100% 0%, color-mix(in srgb, var(--accent) 18%, transparent), transparent 70%), radial-gradient(50vmax 40vmax at 0% 100%, color-mix(in srgb, var(--tag-question, var(--accent)) 10%, transparent), transparent 70%), radial-gradient(circle, color-mix(in srgb, var(--border-strong) 45%, transparent) 1px, transparent 1.5px) 0 0 / 28px 28px",
      }}
    />
  );
}

/** Ask → Vote → On screen, with the current step lit. */
function StageBar({ stage }: { stage: Stage }) {
  const at = stage === "ask" ? 0 : stage === "vote" ? 1 : 2;
  const allDone = stage === "full" || stage === "ended";
  return (
    <ol className="flex items-center gap-[1.2vmin]" aria-label="Round stages" data-testid="stage-bar">
      {STEPS.map((s, i) => {
        const current = !allDone && i === at;
        const done = allDone || i < at;
        const Icon = done ? Check : s.icon;
        return (
          <Fragment key={s.key}>
            {i > 0 && (
              <li aria-hidden className="h-[0.6vmin] min-h-1 flex-1 overflow-hidden rounded-full bg-line">
                <span className="block h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: done || current ? "100%" : "0%" }} />
              </li>
            )}
            <li
              aria-current={current ? "step" : undefined}
              className={`flex items-center gap-2 rounded-full px-[1.6vmin] py-[0.8vmin] font-heading font-bold transition-colors ${T_BODY} ${
                current ? "bg-accent text-on-accent shadow-lg" : done ? "bg-surface text-fg elevated" : "bg-surface/60 text-fg-muted elevated"
              }`}
              data-testid={`step-${s.key}`}
            >
              <span className="relative grid size-[1.6em] place-items-center rounded-full bg-black/10">
                {current && <span className="anim-ping absolute inset-0 rounded-full bg-on-accent/30" />}
                <Icon aria-hidden className="relative size-[0.9em]" />
              </span>
              <span className="tabular text-[0.7em] opacity-70">{i + 1}</span>
              {s.label}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

function NowCard({
  stage,
  view,
  now,
  busy,
  error,
  result,
  onAction,
  onNext,
}: {
  stage: Stage;
  view: HostView;
  now: number;
  busy: boolean;
  error: string | null;
  result: { round: number; newIds: string[] } | null;
  onAction: (a: Action) => void;
  onNext: () => void;
}) {
  const g = view.gate;
  const n = result?.newIds.length ?? 0;
  const copy: Record<Stage, { title: string; sub: string }> = {
    ask: g.askClosed
      ? { title: "New questions stopped", sub: "Start a vote to go through the questions already asked." }
      : {
          title: "Students are asking",
          sub: `Questions wait here, unseen. Start the vote when you want them. It needs at least ${CONFIG.mix.b}, so nobody's question goes out alone.`,
        },
    vote: { title: "The class is voting", sub: "Every phone shows the same questions. No counts, live or after, so nobody can tell who agreed." },
    results: {
      title: `Round ${result?.round ?? g.round - 1} results`,
      sub:
        (n > 0 ? `${n} new question${n === 1 ? "" : "s"} on the screen. ` : "No question had enough agreement this time. ") +
        (g.limitReached ? "The screen is now full." : "Everything else was deleted, unseen."),
    },
    full: { title: "The screen is full", sub: `${g.maxApprovals} questions approved. Start a new session for more.` },
    ended: { title: "Session ended", sub: "Everything the class didn't approve was deleted." },
  };
  const { title, sub } = copy[stage];
  const left = g.voteEndsAt ? g.voteEndsAt - now : 0;

  const icon =
    stage === "vote" ? (
      <VoteRing left={left} total={g.voteSec * 1000} />
    ) : (
      <span className={`grid size-[clamp(4rem,12vmin,8rem)] shrink-0 place-items-center rounded-full ${stage === "results" && n > 0 ? "bg-tag-praise/15 text-tag-praise" : "bg-accent/20 text-accent-text"}`}>
        {stage === "ask" ? (
          g.askClosed ? (
            <Lock aria-hidden className="size-1/2" />
          ) : (
            <MessageCircleQuestion aria-hidden className="anim-float size-1/2" />
          )
        ) : stage === "results" ? (
          <Sparkles aria-hidden className="size-1/2" />
        ) : stage === "full" ? (
          <Flag aria-hidden className="size-1/2" />
        ) : (
          <Check aria-hidden className="size-1/2" />
        )}
      </span>
    );

  const action =
    stage === "ask" ? (
      <button type="button" className={CTA} onClick={() => onAction("start-vote")} disabled={busy} data-testid="start-vote">
        <Play aria-hidden className="size-[1em] fill-current" /> Start vote
      </button>
    ) : stage === "vote" ? (
      <button type="button" className={CTA_QUIET} onClick={() => onAction("end-vote")} disabled={busy} data-testid="end-vote">
        <Square aria-hidden className="size-[0.9em] fill-current" /> End vote now
      </button>
    ) : stage === "results" && !g.limitReached ? (
      <button type="button" className={CTA} onClick={onNext} data-testid="next-round">
        Next round <ArrowRight aria-hidden className="size-[1em]" />
      </button>
    ) : null;

  return (
    <section
      className="relative overflow-hidden rounded-[calc(var(--radius-card)*1.5)] bg-surface p-[2.6vmin] shadow-xl elevated"
      aria-live="polite"
      data-testid="stage-panel"
      data-stage={stage}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -left-[10vmin] -top-[10vmin] size-[36vmin] rounded-full"
        style={{ background: `radial-gradient(circle, color-mix(in srgb, var(${stage === "results" && n > 0 ? "--tag-praise" : "--accent"}) 22%, transparent), transparent 70%)` }}
      />
      <div key={stage} className="anim-pop relative flex flex-wrap items-center gap-[2.4vmin]">
        {icon}
        <div className="min-w-[14rem] flex-1 space-y-[0.8vmin]">
          <h1 className={T_TITLE} data-testid="gate-status">
            {title}
          </h1>
          <p className={`text-fg-muted ${T_BODY}`}>{sub}</p>
        </div>
        {action}
      </div>
      {error && (
        <p role="alert" className={`relative mt-[1.4vmin] rounded-[var(--radius-input)] bg-tag-concern/10 px-3 py-2 font-medium text-tag-concern ${T_BODY}`} data-testid="board-error">
          {error}
        </p>
      )}
    </section>
  );
}

const CTA = `inline-flex min-h-[max(3.25rem,8vmin)] shrink-0 items-center gap-3 rounded-full bg-accent px-[3vmin] font-heading text-[clamp(1.2rem,3vmin,2rem)] font-bold text-on-accent shadow-lg transition-transform hover:scale-[1.03] active:scale-[0.98] disabled:opacity-50`;
const CTA_QUIET = `inline-flex min-h-[max(3.25rem,8vmin)] shrink-0 items-center gap-3 rounded-full border-2 border-line-strong bg-surface px-[3vmin] font-heading text-[clamp(1.1rem,2.6vmin,1.75rem)] font-bold transition-colors hover:border-fg disabled:opacity-50`;

/** The vote's time left, as a ring that empties. Red in the last 10 seconds. */
function VoteRing({ left, total }: { left: number; total: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const share = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const urgent = left <= 10_000;
  return (
    <span className="relative grid size-[clamp(5rem,15vmin,10rem)] shrink-0 place-items-center" data-testid="vote-ring">
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx={50} cy={50} r={r} fill="none" stroke="var(--border-subtle)" strokeWidth={8} />
        <circle
          cx={50}
          cy={50}
          r={r}
          fill="none"
          stroke={urgent ? "var(--tag-concern)" : "var(--accent)"}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - share)}
          style={{ transition: "stroke-dashoffset 1s linear" }}
        />
      </svg>
      <span className={`relative font-heading font-bold tabular text-[clamp(1.3rem,4vmin,2.6rem)] ${urgent ? "text-tag-concern" : ""}`}>{formatClock(left)}</span>
    </span>
  );
}

/** The session's places on the big screen: approved questions fill them in order. */
function Slots({ approved, max, newIds }: { approved: HostView["gate"]["approved"]; max: number; newIds: string[] }) {
  const count = Math.max(max, approved.length);
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-[1.2vmin]" aria-labelledby="on-screen-title">
      <h2 id="on-screen-title" className={`flex items-center gap-2 font-heading font-bold ${T_BODY}`}>
        <Megaphone aria-hidden className="size-[1.1em] text-accent-text" /> Approved by the class
        <span className="ml-auto tabular font-semibold text-fg-muted" data-testid="slot-count">
          {approved.length} / {max}
        </span>
      </h2>
      <ol className="grid min-h-0 flex-1 gap-[1.2vmin]" style={{ gridTemplateRows: `repeat(${count}, minmax(0, 1fr))` }} data-testid="gate-approved">
        {Array.from({ length: count }, (_, i) => {
          const a = approved[i];
          if (!a) {
            return (
              <li
                key={`empty-${i}`}
                className={`flex items-center gap-[1.6vmin] rounded-[var(--radius-card)] border-2 border-dashed border-line-strong/70 px-[2vmin] text-fg-muted ${T_BODY}`}
                data-testid={i === approved.length ? "gate-empty" : undefined}
              >
                <span className="grid size-[1.8em] place-items-center rounded-full border-2 border-dashed border-line-strong/70 font-heading font-bold tabular">{i + 1}</span>
                {i === approved.length ? "Waiting for the class to approve a question" : ""}
              </li>
            );
          }
          const fresh = newIds.includes(a.id);
          return (
            <li
              key={a.id}
              className={`relative flex min-h-0 items-start gap-[1.6vmin] overflow-hidden rounded-[var(--radius-card)] bg-surface px-[2vmin] py-[1.4vmin] shadow-md elevated ${fresh ? "anim-pop ring-4 ring-tag-praise/50" : ""}`}
              data-testid="approved-item"
            >
              <span aria-hidden className="absolute inset-y-0 left-0 w-[0.8vmin] bg-accent" />
              <span className="mt-[0.2em] grid size-[clamp(1.8rem,4.6vmin,3rem)] shrink-0 place-items-center rounded-full bg-accent font-heading font-bold text-on-accent tabular text-[clamp(1rem,2.4vmin,1.5rem)]">
                {i + 1}
              </span>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {a.bullets.map((b, j) => (
                  <p key={j} className="text-[clamp(1.15rem,3.2vmin,2.1rem)] font-medium leading-snug">
                    {b}
                  </p>
                ))}
                <p className={`mt-1 tabular text-fg-muted ${T_SMALL}`}>{new Date(a.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
              </div>
              {fresh && <span className={`shrink-0 rounded-full bg-tag-praise px-3 py-0.5 font-bold text-white ${T_SMALL}`}>New</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** An on/off switch with its state in words. */
function Switch({ on, label, onClick, disabled, testId }: { on: boolean; label: string; onClick: () => void; disabled?: boolean; testId: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-[max(2.5rem,4.6vmin)] items-center gap-[1vmin] rounded-full px-[1vmin] font-medium transition-colors hover:bg-raised disabled:opacity-50"
      data-testid={testId}
    >
      <span className={`relative h-[1.5em] w-[2.7em] shrink-0 rounded-full transition-colors ${on ? "bg-tag-praise" : "bg-line-strong"}`}>
        <span className={`absolute top-[0.2em] left-[0.2em] size-[1.1em] rounded-full bg-white shadow transition-transform ${on ? "translate-x-[1.2em]" : ""}`} />
      </span>
      <span>{label}</span>
      <span className={`font-bold ${on ? "text-tag-praise" : "text-fg-muted"}`}>{on ? "On" : "Off"}</span>
    </button>
  );
}
