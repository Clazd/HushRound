"use client";

/**
 * Class Gate screens (F21): S10 Ask + S11 Vote (phone, Night) and the approved
 * questions board (projector, Day). The projector only ever receives
 * approved items, so it can't show anything else.
 */
import { useState } from "react";
import { Check, Megaphone, MessageCircleQuestion, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { CommentBox, FlagBanner, formatClock, HomeLink, JoinedCounter, PrimaryButton, PrivacyCheckCard, QRPanel, SecondaryButton, ProjectorStage, STAGE_H1, STAGE_TEXT } from "@/components/ui";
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
      setNotice(`Sent. It goes to the class together with other questions, or on its own within about ${Math.round(CONFIG.gate.maxWaitSec / 60)} minutes if few others are asking.`);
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
        {questions.length === 0 ? (
          <p className="text-fg-muted" data-testid="no-questions">
            None to vote on right now.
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
        <p className="text-xs text-fg-muted" data-testid="gate-rule">
          If {share} the voters agree, it goes on the big screen. Otherwise it is deleted and nobody else sees it.
        </p>
      </section>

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
              Questions wait so they go out together and nobody can tell which one is yours. If few others are asking, yours may go out on its own
              after about {Math.round(CONFIG.gate.maxWaitSec / 60)} minutes.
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
          <p className="mt-1 text-xs text-fg-muted">{a.percent.value === null ? "Approved" : `${a.percent.display} agree`}</p>
        </article>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------- projector

export function GateBoard({
  view,
  joinUrl,
  corner,
  offline = false,
  error = null,
}: {
  view: HostView;
  joinUrl: string;
  corner: React.ReactNode;
  offline?: boolean;
  error?: string | null;
}) {
  const g = view.gate;
  const items = [...g.approved].reverse();
  return (
    <ProjectorStage qr={<QRPanel url={joinUrl} code={view.joinCode} />} qrShare={36} testId="gate-board">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className={STAGE_H1}>Approved by the class</h1>
        {corner}
      </div>
      {items.length === 0 ? (
        <p className={`text-fg-muted ${STAGE_TEXT}`} data-testid="gate-empty">
          Scan to ask and vote. Questions the class agrees with appear here.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-[2vmin] overflow-y-auto" data-testid="gate-approved">
          {items.map((a) => (
            <li key={a.id} className="rounded-[var(--radius-card)] bg-surface p-[2.5vmin] elevated" data-testid="approved-item">
              <p className="flex items-center gap-2 text-[clamp(1rem,2.2vmin,1.25rem)] font-semibold text-fg-muted">
                <Megaphone aria-hidden className="size-[1.2em]" /> The class asks
              </p>
              {a.bullets.map((b, i) => (
                <p key={i} className="text-[clamp(1.25rem,4vmin,2.25rem)] leading-snug">
                  {b}
                </p>
              ))}
              <p className="mt-2 flex flex-wrap gap-x-6 tabular text-fg-muted text-[clamp(1rem,2.6vmin,1.5rem)]">
                <span>{a.percent.value === null ? "Approved" : `${a.percent.display} agree`}</span>
                <span>{new Date(a.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-4">
        <JoinedCounter joined={view.joined} large />
        <p className={`text-fg-muted ${STAGE_TEXT}`} data-testid="gate-status">
          {g.ended
            ? "Session ended."
            : g.limitReached
              ? "The screen is full for this session. Start a new session for more."
              : g.voting
                ? "The class is voting on questions now."
                : ""}
        </p>
      </div>
      {(offline || error) && (
        <div className="space-y-2">
          {offline && <p className="text-xl text-fg-muted">Offline. Retrying…</p>}
          {error && (
            <p role="alert" className="text-xl text-tag-concern">
              {error}
            </p>
          )}
        </div>
      )}
    </ProjectorStage>
  );
}
