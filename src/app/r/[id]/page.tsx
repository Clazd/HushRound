"use client";

/**
 * Student screens S1–S5 and S9 (Night theme).
 *
 * - The draft and the approved comment live only in page memory (§10.9 rule 4)
 *   and are cleared at "I'm done".
 * - The approved comment is NOT sent when approved. It is sent inside the one
 *   fixed-size final message at "I'm done", which every student sends, writer
 *   or not (F3). Non-writers send a same-size dummy.
 * - From S4 on, writers and non-writers see the same flow (§10.9 rule 7).
 */
import { motion } from "framer-motion";
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { Pencil, RefreshCw, WifiOff } from "lucide-react";
import {
  BelowKNotice,
  CommentBox,
  FlagBanner,
  ImDoneButton,
  JoinedCounter,
  SEALED_TRUST_LINE,
  PrimaryButton,
  PrivacyCheckCard,
  SecondaryButton,
  Starfield,
  TagChip,
  ThemeRoot,
  TimerRing,
  TrustLine,
  formatClock,
} from "@/components/ui";
import { api } from "@/lib/client/api";
import { usePoll, useReducedMotionPref, useServerNow } from "@/lib/client/hooks";
import { deviceTokenStore } from "@/lib/client/storage";
import type { RewriteResponse, StudentView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";
import { CoSign, ContextQuestion, LiveSignals, Rubric } from "@/components/student";
import { buildDoneBody, type FinalInner } from "@/lib/mix/final-message";
import { buildSealedMessage } from "@/lib/client/sealed";
import { sealedRule } from "@/components/sealed";
import { GateStudent } from "@/components/gate";

type Stage = "write" | "checking" | "check" | "joining-mix" | "mixed";
type Approved = { round: number; item: { bullets: string[]; tag: RewriteResponse["preview"]["tag"] }; sig: string; sealSig?: string };

/** Send the final message this many ms before the grace period ends, if the student hasn't tapped. */
const AUTO_SEND_MS = 4000;

export default function StudentRoom({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const tokenRef = useRef<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "no-token" | "ended">("loading");
  const [view, setView] = useState<StudentView | null>(null);
  const [offset, setOffset] = useState(0);
  const [offline, setOffline] = useState(false);

  const [round, setRound] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [stage, setStage] = useState<Stage>("write");
  const [check, setCheck] = useState<RewriteResponse | null>(null);
  const [approved, setApproved] = useState<Approved | null>(null);
  const [group, setGroup] = useState<number | null>(null); // F14 context answer
  const [ratings, setRatings] = useState<(number | null)[]>(() => CONFIG.rubric.map(() => null)); // F12
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<number>(0); // last round whose final message was accepted
  const pending = useRef<{ round: number; body: string } | null>(null); // one queued send
  const sending = useRef(false);

  useEffect(() => {
    tokenRef.current = deviceTokenStore.get(id);
    setStatus(tokenRef.current ? "ok" : "no-token");
  }, [id]);

  const headers = () => ({ "x-device-token": tokenRef.current ?? "" });

  const flushPending = useCallback(async () => {
    const p = pending.current;
    if (!p || sending.current) return;
    sending.current = true;
    const res = await api<{ ok: true }>(`/api/sessions/${id}/done`, { method: "POST", headers: headers(), rawBody: p.body });
    sending.current = false;
    if (res.ok || res.status === 409) {
      // Accepted, or the round is over (nothing more to do either way).
      pending.current = null;
      setSent(p.round);
    } else if (res.offline) {
      setOffline(true);
    } else {
      pending.current = null;
      setError(res.error);
    }
  }, [id]);

  const refresh = useCallback(async () => {
    if (!tokenRef.current) return;
    await flushPending();
    const res = await api<StudentView>(`/api/sessions/${id}/student`, { headers: headers() });
    if (res.ok) {
      setView(res.data);
      setOffset(res.data.now - Date.now());
      setOffline(false);
      if (res.data.sentFinal) setSent((s) => Math.max(s, res.data.round.n));
    } else if (res.status === 404) {
      deviceTokenStore.clear(id);
      setStatus("ended");
      // Session gone: forget everything in memory too.
      setDraft("");
      setApproved(null);
      setCheck(null);
    } else if (res.status === 403) {
      setStatus("no-token");
    } else if (res.offline) {
      setOffline(true);
    }
  }, [id, flushPending]);

  usePoll(refresh, CONFIG.pollMs, status === "ok");
  const now = useServerNow(offset);

  // New round: start fresh.
  useEffect(() => {
    if (view && view.round.n !== round) {
      setRound(view.round.n);
      setDraft("");
      setStage("write");
      setCheck(null);
      setApproved(null);
      setGroup(null);
      setRatings(CONFIG.rubric.map(() => null));
      setError(null);
    }
  }, [view, round]);

  const r = view?.round;
  const writingLeft = r ? (r.paused ? (r.pausedRemainingMs ?? 0) : r.writingEndsAt - now) : 0;
  const phase: "writing" | "closing" | "mixing" | "released" | "below_k" | "live" | "ended" | "sealed" | null = !r
    ? null
    : view?.sealed
      ? view.sealed.collecting
        ? "writing"
        : "sealed"
      : r.phase === "writing" && (r.paused || writingLeft > 0)
      ? "writing"
      : (r.phase === "writing" || r.phase === "closing") && now < r.closingEndsAt
        ? "closing"
        : r.phase === "writing" || r.phase === "closing"
          ? "mixing"
          : r.phase;
  const hasSent = !!r && sent >= r.n;

  const sendFinal = useCallback(() => {
    if (!view || sent >= view.round.n || pending.current) return;
    const hasComment = approved !== null && approved.round === view.round.n;
    const rated = view.mode === "presentations" && ratings.every((x) => x !== null);
    const inner: FinalInner =
      hasComment || rated
        ? {
            v: 1,
            kind: "real",
            ...(hasComment ? { item: approved.item, sig: approved.sig } : {}),
            ...(hasComment && group !== null ? { group } : {}),
            ...(rated ? { ratings: ratings as number[] } : {}),
          }
        : { v: 1, kind: "dummy" };
    pending.current = { round: view.round.n, body: buildDoneBody(view.round.n, inner) };
    // Clear the draft and the approved text from memory now (§10.9 rule 4).
    setDraft("");
    setCheck(null);
    setApproved(null);
    setGroup(null);
    setRatings(CONFIG.rubric.map(() => null));
    void flushPending();
  }, [view, sent, approved, group, ratings, flushPending]);

  // Sealed (F16 + F17): the phone encrypts the comment (or a dummy) and the ratings (or zeros).
  const [sealing, setSealing] = useState(false);
  const sendSealed = useCallback(async () => {
    if (!view?.sealed || sealing || sent >= view.round.n) return;
    setSealing(true);
    setError(null);
    await new Promise((res) => setTimeout(res, 20)); // let "Sealing…" paint before the big-number maths
    const comment = approved?.sealSig ? { item: approved.item, sig: approved.sealSig } : null;
    const rated = ratings.every((x) => x !== null) ? (ratings as number[]) : null;
    const msg = buildSealedMessage(id, view.sealed, comment, rated);
    // Clear the draft, the comment and the ratings from memory now (§10.9 rule 4).
    setDraft("");
    setCheck(null);
    setApproved(null);
    setRatings(CONFIG.rubric.map(() => null));
    const res = await api(`/api/sessions/${id}/sealed`, { method: "POST", headers: headers(), body: msg });
    setSealing(false);
    if (res.ok || res.status === 409) setSent(view.round.n);
    else setError(res.offline ? "You're offline. Try again in a moment." : res.error);
  }, [id, view, sealing, sent, approved, ratings]);

  // If the student never taps, send near the end of the grace period anyway.
  useEffect(() => {
    if (phase === "closing" && !hasSent && r && r.closingEndsAt - now < AUTO_SEND_MS) sendFinal();
  }, [phase, hasSent, r, now, sendFinal]);

  async function runCheck() {
    setError(null);
    setStage("checking");
    const res = await api<RewriteResponse>(`/api/sessions/${id}/rewrite`, { method: "POST", headers: headers(), body: { text: draft } });
    if (res.ok) {
      setCheck(res.data);
      setStage("check");
    } else {
      setError(res.error);
      setStage("write");
    }
  }

  async function applyGenericFlag(flagIndex: number) {
    if (!check) return;
    const res = await api<RewriteResponse>(`/api/sessions/${id}/generalize`, {
      method: "POST",
      headers: headers(),
      body: { preview: check.preview, previewSig: check.previewSig, round: check.round, flagIndex },
    });
    if (res.ok) setCheck(res.data);
    else setError(res.error);
  }

  function approve() {
    if (!check) return;
    setApproved({ round: check.round, item: { bullets: check.preview.bullets, tag: check.preview.tag }, sig: check.itemSig, sealSig: check.sealSig });
    setStage("joining-mix");
  }

  // ------------------------------------------------------------ render

  if (status === "no-token" || status === "ended") {
    return (
      <Shell>
        <div className="space-y-3 text-center" data-testid={status === "ended" ? "session-ended" : "not-joined"}>
          <h1 className="font-heading text-3xl font-bold">{status === "ended" ? "This session has ended" : "You're not in this round"}</h1>
          <p className="text-fg-muted">
            {status === "ended" ? "Everything from it has been deleted." : "Scan the QR code on the screen to join."}
          </p>
          {status === "no-token" && (
            <Link href="/join" className="font-semibold text-accent-text underline">
              Type a code instead
            </Link>
          )}
        </div>
      </Shell>
    );
  }
  if (!view || !r || !phase) {
    return (
      <Shell>
        <p className="text-center text-fg-muted">{offline ? "You're offline. Retrying…" : "Loading…"}</p>
      </Shell>
    );
  }

  const header = (
    <div className="flex flex-col items-start gap-2">
      <TrustLine text={view.sealed ? SEALED_TRUST_LINE : undefined} />
      <p className="flex items-center gap-2 text-sm text-fg-muted" data-testid="youre-in">
        You&apos;re in · <JoinedCounter joined={view.joined} />
      </p>
      {offline && (
        <p className="flex items-center gap-2 text-sm text-accent-text" role="status">
          <WifiOff aria-hidden className="size-4" /> You&apos;re offline. We&apos;ll retry automatically.
        </p>
      )}
    </div>
  );

  // Sealed: sent, or collection closed.
  if (view.sealed && (hasSent || phase === "sealed")) {
    return (
      <Shell header={header}>
        <section className="space-y-3 text-center" data-testid={hasSent ? "sealed-sent" : "sealed-closed"}>
          <h1 className="font-heading text-3xl font-bold">{hasSent ? "Sealed. Thank you." : "Collection has closed"}</h1>
          <p className="text-fg-muted">{sealedRule(view.sealed.unsealAfter)}</p>
        </section>
      </Shell>
    );
  }

  // S10 + S11: Class Gate (ask, vote).
  if (view.gate) {
    return (
      <Shell header={header}>
        <GateStudent id={id} view={view} headers={headers} now={now} />
      </Shell>
    );
  }

  // S7: live signals.
  if (phase === "live" || phase === "ended") {
    return (
      <Shell header={header}>
        <LiveSignals id={id} view={view} headers={headers} now={now} onRefresh={refresh} />
      </Shell>
    );
  }

  // S5: round end. The same screen for everyone.
  if (phase === "closing") {
    return (
      <Shell header={header}>
        <section className="space-y-6 text-center" data-testid="s5">
          {hasSent || pending.current ? (
            <>
              <h1 className="font-heading text-3xl font-bold">Thanks. You&apos;re done.</h1>
              <p className="text-fg-muted">
                {view.mode === "presentations"
                  ? "Everyone's feedback is mixed and goes to the presenter together."
                  : "Everyone's comments are revealed together on the big screen."}
              </p>
            </>
          ) : (
            <>
              <h1 className="font-heading text-3xl font-bold">Time&apos;s up</h1>
              <p className="text-fg-muted">Everyone taps the same button, whether you wrote something or not.</p>
              <ImDoneButton onClick={sendFinal} />
              <p className="text-sm tabular text-fg-muted">{formatClock(r.closingEndsAt - now)} left. Keep this page open.</p>
            </>
          )}
        </section>
      </Shell>
    );
  }

  // S6: co-sign the Class Voice statements after the reveal.
  if (phase === "released" && view.cosign) {
    return (
      <Shell header={header}>
        <CoSign key={r.n} id={id} view={view} headers={headers} now={now} />
      </Shell>
    );
  }

  if (phase === "mixing" || phase === "released") {
    return (
      <Shell header={header}>
        <section className="space-y-3 text-center" data-testid="round-closed">
          <h1 className="font-heading text-3xl font-bold">{phase === "mixing" ? "Mixing…" : "Round finished"}</h1>
          <p className="text-fg-muted">
            {view.mode === "presentations"
              ? "The presenter gets everyone's feedback together, shuffled, with no names."
              : "Look at the big screen. Everyone's comments are shuffled and shown together."}
          </p>
        </section>
      </Shell>
    );
  }

  if (phase === "below_k") {
    return (
      <Shell header={header}>
        <BelowKNotice k={view.k} />
      </Shell>
    );
  }

  // Writing phase: S2 / S3 / S4.
  const sealedSend = view.sealed ? (
    <div className="space-y-2">
      <ImDoneButton onClick={sendSealed} disabled={sealing} />
      <p className="text-center text-sm text-fg-muted">
        {sealing
          ? "Sealing on your phone…"
          : "Everyone taps the same button, with or without a comment. Your phone encrypts it before sending; text you haven't checked isn't sent."}
      </p>
    </div>
  ) : null;
  const timer = view.sealed ? (
    <p className="rounded-[var(--radius-input)] border-l-4 border-accent bg-surface p-3 text-sm" data-testid="sealed-rule">
      {sealedRule(view.sealed.unsealAfter)} If fewer than {view.k} people write, no comment is shown.
    </p>
  ) : (
    <div className="flex items-center gap-4">
      <TimerRing remainingMs={writingLeft} totalMs={view.timerSec * 1000} paused={r.paused} />
      <p className="text-sm text-fg-muted">
        {r.label ? `Feedback for ${r.label}. ` : `Round ${r.n}. `}
        If fewer than {view.k} people write, nothing is shown and every comment is deleted.
      </p>
    </div>
  );

  return (
    <Shell header={header}>
      {stage === "write" || stage === "checking" ? (
        <section className="space-y-5" data-testid="s2">
          {timer}
          {view.mode === "presentations" && <Rubric ratings={ratings} onChange={setRatings} />}
          {view.sealed && (
            <div className="space-y-2">
              <p className="font-medium">Rate the course (optional)</p>
              <Rubric ratings={ratings} onChange={setRatings} criteria={CONFIG.sealed.rubric} />
            </div>
          )}
          <CommentBox
            label={view.mode === "presentations" ? "One comment for the presenter (optional)" : (view.prompt ?? "What's on your mind?")}
            value={draft}
            onChange={setDraft}
            maxLength={CONFIG.maxInputChars}
          />
          {view.context && <ContextQuestion context={view.context} value={group} onChange={setGroup} />}
          {approved && <p className="text-sm text-fg-muted">Your approved comment stays in the mix until you approve a new one.</p>}
          {error && (
            <p role="alert" className="text-tag-concern">
              {error}
            </p>
          )}
          <PrimaryButton full size="lg" onClick={runCheck} disabled={!draft.trim() || stage === "checking"} data-testid="check-privacy">
            {stage === "checking" ? "Checking privacy…" : "Check privacy"}
          </PrimaryButton>
          {sealedSend}
          <p className="text-xs text-fg-muted">
            {view.sealed
              ? "Your words are rewritten so your style doesn't give you away. The rewrite happens before sealing, so our AI provider sees the text; it may keep it for up to 30 days for abuse monitoring and doesn't use it for training. HushRound only ever stores the sealed version."
              : "Your words are rewritten so your style doesn't give you away. Our AI provider may keep text for up to 30 days for abuse monitoring and doesn't use it for training. HushRound deletes everything tonight."}
          </p>
        </section>
      ) : stage === "check" && check ? (
        <section className="space-y-5" data-testid="s3">
          <h1 className="font-heading text-2xl font-bold">This is what your professor will see</h1>
          <PrivacyCheckCard original={draft} bullets={check.preview.bullets} />
          <TagChip tag={check.preview.tag} />
          {check.preview.flags.map((f, i) =>
            f.kind === "quasi" ? (
              <FlagBanner key={i} phrase={f.phrase} reason={f.reason} onGeneric={() => applyGenericFlag(i)} onEdit={() => setStage("write")} />
            ) : (
              <FlagBanner key={i} phrase={f.phrase} reason={f.reason} removed />
            ),
          )}
          {error && (
            <p role="alert" className="text-tag-concern">
              {error}
            </p>
          )}
          <div className="grid gap-3">
            <PrimaryButton full size="lg" onClick={approve} data-testid="approve">
              Approve
            </PrimaryButton>
            <div className="grid grid-cols-2 gap-3">
              <SecondaryButton full onClick={() => setStage("write")}>
                <Pencil aria-hidden className="size-4" /> Edit
              </SecondaryButton>
              <SecondaryButton full onClick={runCheck}>
                <RefreshCw aria-hidden className="size-4" /> Try again
              </SecondaryButton>
            </div>
          </div>
        </section>
      ) : (
        <InTheMix
          animate={stage === "joining-mix"}
          bullets={approved?.item.bullets ?? []}
          onAnimated={() => setStage("mixed")}
          onEdit={() => setStage("write")}
          timer={
            view.sealed ? (
              <>
                {timer}
                {sealedSend}
              </>
            ) : (
              timer
            )
          }
          editLabel={view.sealed ? "Edit" : undefined}
        />
      )}
    </Shell>
  );
}

/** S4: the comment shrinks into a star and joins the sky (about 800 ms). */
function InTheMix({
  animate,
  bullets,
  onAnimated,
  onEdit,
  timer,
  editLabel = "Edit until the round ends",
}: {
  animate: boolean;
  bullets: string[];
  onAnimated: () => void;
  onEdit: () => void;
  timer: React.ReactNode;
  editLabel?: string;
}) {
  const reduced = useReducedMotionPref();
  return (
    <section className="space-y-6" data-testid="s4">
      <div className="relative h-48">
        {animate ? (
          <motion.div
            className="absolute inset-x-0 top-0 rounded-[var(--radius-card)] bg-raised p-4"
            initial={{ opacity: 1, scale: 1, y: 0 }}
            animate={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.04, y: -160, borderRadius: 999 }}
            transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
            onAnimationComplete={onAnimated}
          >
            {bullets.map((b, i) => (
              <p key={i}>{b}</p>
            ))}
          </motion.div>
        ) : (
          <motion.div
            className="absolute inset-0 grid place-items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
          >
            <span aria-hidden className="text-5xl text-star drop-shadow-[0_0_12px_var(--star)]">
              ✦
            </span>
          </motion.div>
        )}
      </div>
      <h1 className="text-center font-heading text-2xl font-bold">Your comment is in the mix.</h1>
      <p className="text-center text-fg-muted">You can&apos;t tell which star is yours, and neither can anyone else.</p>
      {timer}
      <SecondaryButton full onClick={onEdit}>
        <Pencil aria-hidden className="size-4" /> {editLabel}
      </SecondaryButton>
    </section>
  );
}

function Shell({ header, children }: { header?: React.ReactNode; children: React.ReactNode }) {
  return (
    <ThemeRoot theme="night" className="relative">
      <Starfield />
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 py-6">
        {header}
        <div className="flex flex-1 flex-col justify-center">{children}</div>
      </main>
    </ThemeRoot>
  );
}
