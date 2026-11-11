"use client";

/**
 * F21 Class Gate screens: S10 Ask + S11 Vote (phone, Night) and the approved
 * questions board (projector, Day). The projector only ever receives
 * approved items, so it can't show anything else.
 */
import { useState } from "react";
import { Check, Gauge, HelpCircle, Megaphone, MessageCircleQuestion, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { CommentBox, FlagBanner, formatClock, JoinedCounter, NoiseNote, PrimaryButton, PrivacyCheckCard, QRPanel, SecondaryButton, TrustLine } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { HostView, RewriteResponse, StudentView } from "@/lib/client/types";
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
      className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border px-3 font-semibold ${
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
  const g = view.gate!;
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
      body: { preview: check.preview, previewSig: check.previewSig, round: check.round, flagIndex },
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
      setNotice("Your question is waiting to be mixed with others. It appears to the class in a batch, not on its own.");
    } else setError(res.error);
  }

  if (g.ended) {
    return (
      <section className="space-y-3 text-center" data-testid="live-finished">
        <h1 className="font-heading text-3xl font-bold">This session has ended</h1>
        <p className="text-fg-muted">Thanks for your questions and votes.</p>
      </section>
    );
  }

  const presets = g.open.filter((q) => q.preset);
  const questions = g.open.filter((q) => !q.preset);
  return (
    <div className="space-y-8" data-testid="gate">
      {g.limitReached && (
        <p role="status" className="rounded-[var(--radius-input)] border-l-4 border-accent bg-surface p-3 text-sm" data-testid="gate-limit">
          Question limit reached for this session. You can still ask and vote, but nothing more goes to the screen.
        </p>
      )}

      <section className="space-y-3" aria-labelledby="right-now">
        <h2 id="right-now" className="flex items-center gap-2 font-heading text-xl font-bold">
          <Gauge aria-hidden className="size-5" /> Right now
        </h2>
        {presets.map((p) => (
          <article key={p.id} className="space-y-3 rounded-[var(--radius-card)] bg-surface p-4" data-testid="preset">
            <p className="font-heading text-lg font-semibold">{p.bullets[0]}</p>
            <VoteButtons value={votes[p.id]} onVote={(v) => castVote(p.id, v)} skip={false} />
          </article>
        ))}
        <p className="text-xs text-fg-muted">
          Decided every few minutes ({formatClock(g.presetResetAt - now)} left), then votes start over. It reaches the screen when about{" "}
          {Math.round(CONFIG.gate.presetTau * 100)}% of the students who vote agree.
        </p>
      </section>

      <section className="space-y-3" aria-labelledby="class-questions">
        <h2 id="class-questions" className="flex items-center gap-2 font-heading text-xl font-bold">
          <MessageCircleQuestion aria-hidden className="size-5" /> Questions from the class
        </h2>
        {questions.length === 0 ? (
          <p className="text-fg-muted" data-testid="no-questions">
            None yet. Questions appear in batches of at least {CONFIG.live.minTaps}, so nobody can tell who just asked.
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
              {q.endsAt && <p className="text-xs tabular text-fg-muted">{formatClock(q.endsAt - now)} left to vote</p>}
            </article>
          ))
        )}
        <p className="text-xs text-fg-muted">
          A question reaches the professor&apos;s screen only if at least {view.k} people vote and about half of them agree. No counts are
          shown while you vote.
        </p>
      </section>

      <section className="space-y-3" aria-labelledby="ask">
        <h2 id="ask" className="flex items-center gap-2 font-heading text-xl font-bold">
          <HelpCircle aria-hidden className="size-5" /> Ask the class
        </h2>
        {stage === "check" && check ? (
          <div className="space-y-4" data-testid="gate-check">
            <h3 className="font-heading text-lg font-bold">This is what the class will see</h3>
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
          </div>
        ) : (
          <>
            <CommentBox label="Ask the class something…" value={draft} onChange={setDraft} maxLength={CONFIG.maxInputChars} />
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
        <p className="text-xs text-fg-muted">
          Your words are rewritten so your style doesn&apos;t give you away. Questions that insult anyone are not posted. Our AI provider
          may keep text for up to 30 days for abuse monitoring and doesn&apos;t use it for training.
        </p>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- projector

export function GateBoard({ view, joinUrl, corner }: { view: HostView; joinUrl: string; corner: React.ReactNode }) {
  const g = view.gate!;
  const items = [...g.approved].reverse();
  return (
    <main className="grid min-h-dvh grid-cols-1 gap-8 p-8 lg:grid-cols-[minmax(0,34fr)_minmax(0,66fr)]" data-testid="gate-board">
      <QRPanel url={joinUrl} code={view.joinCode} />
      <section className="flex flex-col gap-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-2xl font-semibold text-fg-muted">Class Gate</p>
            <h1 className="font-heading text-[56px] font-bold leading-tight">Approved by the class</h1>
          </div>
          {corner}
        </div>
        {items.length === 0 ? (
          <p className="text-[32px] text-fg-muted" data-testid="gate-empty">
            Nothing yet. Ask and vote on your phone: only what the class approves appears here.
          </p>
        ) : (
          <ul className="space-y-5" data-testid="gate-approved">
            {items.map((a) => (
              <li key={a.id} className="rounded-[var(--radius-card)] bg-surface p-6 elevated" data-testid="approved-item">
                <p className="flex items-center gap-2 text-xl font-semibold text-fg-muted">
                  <Megaphone aria-hidden className="size-6" /> {a.preset ? "The class says" : "The class asks"}
                </p>
                {a.bullets.map((b, i) => (
                  <p key={i} className="text-[36px] leading-snug">
                    {b}
                  </p>
                ))}
                <p className="mt-2 text-2xl tabular text-fg-muted">
                  {a.percent.value === null ? "Approved" : `${a.percent.display} agree`} ·{" "}
                  {new Date(a.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto space-y-2 text-2xl text-fg-muted">
          <p data-testid="gate-status">
            {g.ended
              ? "Session ended."
              : g.limitReached
                ? "Question limit reached for this session. Start a new session for more."
                : `${g.approved.length} approved so far · up to ${g.smallClass ? "about 3" : g.maxApprovals} per session`}
          </p>
          {g.smallClass && !g.limitReached && (
            <p className="text-xl">Small class: each decision uses more of the privacy budget so it stays reliable, so fewer questions fit.</p>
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
