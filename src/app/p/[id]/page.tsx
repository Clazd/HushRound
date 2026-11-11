"use client";

/**
 * H3 Projector · H4 Reveal · H5 Results · H6 Below-k (Day theme, 16:9).
 *
 * Privacy rules (§10.9): the host key is only ever held in JS memory here and
 * never rendered; nothing on screen depends on an individual submission;
 * every number comes from the release pipeline.
 */
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { Download, House, KeyRound, Pause, Play, SkipForward, Trash2, RotateCcw } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { BelowKNotice, JoinedCounter, NoiseNote, PrimaryButton, QRPanel, SecondaryButton, TagChip, ThemeRoot, TimerRing, WeatherHero, formatClock, ProjectorStage, STAGE_H1, STAGE_TEXT } from "@/components/ui";
import { Wordmark } from "@/components/Logo";
import { BreakdownCard, ClassVoiceSection, PresenterHandOff } from "@/components/host";
import { GateBoard } from "@/components/gate";
import { api } from "@/lib/client/api";
import { usePoll, useServerNow } from "@/lib/client/hooks";
import { hostKeyStore } from "@/lib/client/storage";
import type { HostView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";
import { exportResultsPdf } from "@/lib/client/export";
import { TAGS } from "@/lib/rewrite/types";

type Status = "loading" | "ok" | "no-key" | "forbidden" | "ended" | "deleted";

export default function Projector({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const keyRef = useRef<string | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [view, setView] = useState<HostView | null>(null);
  const [offset, setOffset] = useState(0);
  const [offline, setOffline] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [revealed, setRevealed] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    keyRef.current = hostKeyStore.get(id);
    setStatus(keyRef.current ? "ok" : "no-key");
    try {
      setRevealed(Number(sessionStorage.getItem(`hr:revealed:${id}`) ?? 0));
    } catch {
      /* ignore */
    }
  }, [id]);

  const authHeaders = () => ({ authorization: `Bearer ${keyRef.current ?? ""}` });

  const accept = useCallback((v: HostView) => {
    setView(v);
    setOffset(v.now - Date.now());
    setOffline(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!keyRef.current) return;
    const res = await api<HostView>(`/api/sessions/${id}/host`, { headers: authHeaders() });
    if (res.ok) accept(res.data);
    else if (res.status === 404) setStatus((s) => (s === "deleted" ? s : "ended"));
    else if (res.status === 403) setStatus("forbidden");
    else if (res.offline) setOffline(true);
  }, [id, accept]);

  usePoll(refresh, CONFIG.pollMs, status === "ok");
  const now = useServerNow(offset);

  async function act(action: "pause" | "resume" | "end" | "start" | "next", label?: string) {
    setBusy(true);
    setError(null);
    const res = await api<HostView>(`/api/sessions/${id}/host`, { method: "POST", headers: authHeaders(), body: { action, ...(label ? { label } : {}) } });
    setBusy(false);
    setMenuOpen(false);
    if (res.ok) accept(res.data);
    else setError(res.error);
  }

  async function closeAndDelete() {
    if (!window.confirm("Close this session and delete everything now? This can't be undone.")) return;
    const res = await api(`/api/sessions/${id}`, { method: "DELETE", headers: authHeaders() });
    if (res.ok) {
      hostKeyStore.clear(id);
      keyRef.current = null;
      setStatus("deleted");
    } else setError(res.error);
  }

  function markRevealed(round: number) {
    setRevealed(round);
    try {
      sessionStorage.setItem(`hr:revealed:${id}`, String(round));
    } catch {
      /* ignore */
    }
  }

  if (status !== "ok" && status !== "loading") return <ProjectorMessage status={status} />;
  if (!view) {
    return (
      <ThemeRoot theme="day" className="grid place-items-center">
        <p className="text-3xl text-fg-muted">{offline ? "Offline. Retrying…" : "Loading…"}</p>
      </ThemeRoot>
    );
  }

  const r = view.round;
  // Local view of the phase so the screen flips exactly at zero, before the next poll.
  const writingLeft = r.paused ? (r.pausedRemainingMs ?? 0) : r.writingEndsAt - now;
  const localPhase =
    r.phase === "writing" && !r.paused && writingLeft <= 0 ? (now < r.closingEndsAt ? "closing" : "mixing") : r.phase === "closing" && now >= r.closingEndsAt ? "mixing" : r.phase;

  const corner = (
    <HostCornerMenu
      open={menuOpen}
      setOpen={setMenuOpen}
      paused={r.paused}
      canPause={r.phase === "writing" && localPhase === "writing"}
      canEnd={r.phase === "writing" || (r.phase === "live" && !view.gate?.ended)}
      endLabel={view.settings.mode === "live" ? "End session" : "End round"}
      busy={busy}
      onPause={() => act(r.paused ? "resume" : "pause")}
      onEnd={() => act("end")}
      onHostMenu={() => window.open(`/host/${id}`, "hushround-host", "noopener,width=520,height=760")}
      onClose={closeAndDelete}
    />
  );

  if (r.phase === "released" && view.batch && revealed < r.n) {
    return (
      <ThemeRoot theme="day">
        <Reveal cards={Math.max(6, view.batch.voice.length + view.batch.items.length)} weather={view.batch.aggregates.weather} onDone={() => markRevealed(r.n)} />
      </ThemeRoot>
    );
  }

  if (r.phase === "released" && view.batch) {
    const b = view.batch;
    // Only chips with a real (noisy) number; six "few" chips say nothing.
    const shownTags = TAGS.filter((t) => b.aggregates.tags[t].value !== null);
    const hiddenTags = shownTags.length < TAGS.length;
    return (
      <ThemeRoot theme="day">
        <main className="mx-auto max-w-[1600px] space-y-8 px-10 py-8" data-testid="results">
          <div className="flex items-center justify-between gap-4">
            <Wordmark size={48} />
            {corner}
          </div>
          {b.aggregates.mood && <WeatherHero weather={b.aggregates.weather} headline={b.aggregates.headline} large />}
          {shownTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-3" aria-label="Comment types" data-testid="tag-counts">
              {shownTags.map((t) => (
                <TagChip key={t} tag={t} count={b.aggregates.tags[t]} large />
              ))}
              {hiddenTags && <span className="text-xl text-fg-muted">Other types: too few to count.</span>}
            </div>
          )}
          {!b.aggregates.fresh && <p className="text-xl text-fg-muted">{b.aggregates.headline}</p>}
          {(b.aggregates.mood || shownTags.length > 0) && <NoiseNote className="!text-xl" />}
          {view.settings.prompt && <h2 className="font-heading text-[40px] font-semibold leading-tight">{view.settings.prompt}</h2>}
          <ClassVoiceSection batch={b} cosignEndsAt={view.cosignEndsAt} now={now} />
          {b.breakdown && <BreakdownCard breakdown={b.breakdown} />}
          {b.summaryOnly ? (
            <p className="text-2xl text-fg-muted" data-testid="summary-only">
              {b.voice.length > 0
                ? "Small class: only points several students made are shown."
                : "Small class: no point was shared by several students this round, so nothing is shown. To show every comment, tick “Always show individual comments” next time."}
            </p>
          ) : (
            b.items.length > 0 && b.voice.length > 0 && <h2 className="font-heading text-[40px] font-bold leading-tight">Other comments</h2>
          )}
          <section aria-label="Comments" className="grid gap-6 lg:grid-cols-2">
            {b.items.map((item, i) => (
              <article key={i} className="rounded-[var(--radius-card)] bg-surface p-6 elevated" data-testid="comment">
                <ul className="space-y-2">
                  {item.bullets.map((line, j) => (
                    <li key={j} className="text-[32px] leading-snug">
                      {line}
                    </li>
                  ))}
                </ul>
                <div className="mt-3">
                  <TagChip tag={item.tag} large />
                </div>
              </article>
            ))}
          </section>
          {error && <p role="alert" className="text-2xl text-tag-concern">{error}</p>}
          <div className="flex flex-wrap gap-4 pb-10">
            <SecondaryButton size="lg" onClick={() => exportResultsPdf(view)} data-testid="export-pdf">
              <Download aria-hidden className="size-5" /> Export PDF
            </SecondaryButton>
            <PrimaryButton size="lg" onClick={() => act("next")} disabled={busy} data-testid="next-round">
              <SkipForward aria-hidden className="size-5" /> Next round
            </PrimaryButton>
            <SecondaryButton size="lg" onClick={closeAndDelete} data-testid="close-delete">
              <Trash2 aria-hidden className="size-5" /> Close &amp; delete
            </SecondaryButton>
          </div>
        </main>
      </ThemeRoot>
    );
  }

  // Presentations: the presenter is talking. Students can scan now; rating opens on Start.
  if (view.settings.mode === "presentations" && r.phase === "ready") {
    const readyJoinUrl = `${typeof window === "undefined" ? "" : window.location.origin}/j/${view.joinCode}`;
    return (
      <ThemeRoot theme="day">
        <ProjectorStage qr={<QRPanel url={readyJoinUrl} code={view.joinCode} />}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className={`font-semibold text-fg-muted ${STAGE_TEXT}`}>{r.n === 1 ? "First presenter" : `Presenter ${r.n}`}</p>
            {corner}
          </div>
          <h1 className={`${STAGE_H1} line-clamp-3`} data-testid="up-next">
            Up next: {r.label}
          </h1>
          <p className={`text-fg-muted ${STAGE_TEXT}`}>Scan now. Rating opens when the talk ends.</p>
          <div className="mt-auto flex flex-wrap items-center gap-x-[5vmin] gap-y-[2vmin]">
            <PrimaryButton
              size="lg"
              onClick={() => act("start")}
              disabled={busy}
              className="min-h-[max(3.5rem,8vmin)] px-[max(2rem,4vmin)] text-[clamp(1.125rem,3vmin,2rem)]"
              data-testid="start-rating"
            >
              <Play aria-hidden className="size-[1em]" /> Start rating
            </PrimaryButton>
            <JoinedCounter joined={view.joined} large />
          </div>
          {error && <p role="alert" className="text-xl text-tag-concern">{error}</p>}
        </ProjectorStage>
      </ThemeRoot>
    );
  }

  if (view.settings.mode === "presentations" && r.phase === "released") {
    return (
      <ThemeRoot theme="day">
        <PresenterHandOff view={view} busy={busy} onNext={(label) => act("next", label)} corner={corner} />
      </ThemeRoot>
    );
  }

  if (view.gate) {
    const gateJoinUrl = `${typeof window === "undefined" ? "" : window.location.origin}/j/${view.joinCode}`;
    return (
      <ThemeRoot theme="day">
        <GateBoard view={view} joinUrl={gateJoinUrl} corner={corner} />
      </ThemeRoot>
    );
  }


  if (r.phase === "below_k") {
    return (
      <ThemeRoot theme="day">
        <main className="space-y-8 px-10 py-8">
          <div className="flex items-center justify-between">
            <Wordmark size={48} />
            {corner}
          </div>
          <BelowKNotice k={view.settings.k} large>
            <PrimaryButton size="lg" onClick={() => act("next")} disabled={busy} data-testid="next-round">
              <RotateCcw aria-hidden className="size-5" /> Run another round
            </PrimaryButton>
          </BelowKNotice>
        </main>
      </ThemeRoot>
    );
  }

  // H3: lobby / writing / closing.
  const joinUrl = `${typeof window === "undefined" ? "" : window.location.origin}/j/${view.joinCode}`;
  const total = view.settings.timerSec * 1000;
  return (
    <ThemeRoot theme="day">
      <ProjectorStage qr={<QRPanel url={joinUrl} code={view.joinCode} />}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className={`font-semibold text-fg-muted ${STAGE_TEXT}`}>{r.label ? `Feedback for ${r.label}` : `Round ${r.n}`}</p>
          {corner}
        </div>
        <h1 className={`${STAGE_H1} line-clamp-4`}>{view.settings.mode === "presentations" ? "Rate the presentation" : (view.settings.prompt ?? "What's on your mind?")}</h1>
        <div className="mt-auto flex flex-wrap items-center gap-x-[5vmin] gap-y-[2vmin]">
          {localPhase === "writing" ? (
            <TimerRing remainingMs={writingLeft} totalMs={total} size="projector" paused={r.paused} />
          ) : localPhase === "closing" ? (
            <div className="space-y-[1vmin]" data-testid="closing">
              <p className={STAGE_H1}>Time&apos;s up</p>
              <p className={STAGE_TEXT}>Everyone: tap &ldquo;I&apos;m done&rdquo; on your phone.</p>
              <p className={`tabular text-fg-muted ${STAGE_TEXT}`}>{formatClock(r.closingEndsAt - now)}</p>
            </div>
          ) : (
            <p className={STAGE_H1} data-testid="mixing">
              Mixing…
            </p>
          )}
          <JoinedCounter joined={view.joined} large />
        </div>
        {(offline || error) && (
          <div className="space-y-2">
            {offline && <p className="text-xl text-fg-muted">Offline. Retrying…</p>}
            {error && <p role="alert" className="text-xl text-tag-concern">{error}</p>}
          </div>
        )}
      </ProjectorStage>
    </ThemeRoot>
  );
}

function HostCornerMenu(props: {
  open: boolean;
  setOpen: (v: boolean) => void;
  paused: boolean;
  canPause: boolean;
  canEnd: boolean;
  endLabel: string;
  busy: boolean;
  onPause: () => void;
  onEnd: () => void;
  onHostMenu: () => void;
  onClose: () => void;
}) {
  // Always-visible controls: an icon and a short word each, instead of a hidden list.
  const btn =
    "inline-flex min-h-[max(2.75rem,5vmin)] items-center gap-2 rounded-[var(--radius-button)] border border-line bg-surface px-[max(1rem,1.6vmin)] text-[clamp(1rem,1.9vmin,1.35rem)] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-50";
  return (
    <nav className="flex flex-wrap items-center justify-end gap-2" aria-label="Host controls" data-testid="host-toolbar">
      {props.canPause && (
        <button type="button" className={btn} onClick={props.onPause} disabled={props.busy} data-testid="pause">
          {props.paused ? <Play aria-hidden className="size-[1em]" /> : <Pause aria-hidden className="size-[1em]" />}
          {props.paused ? "Resume" : "Pause"}
        </button>
      )}
      {props.canEnd && (
        <button type="button" className={btn} onClick={props.onEnd} disabled={props.busy} data-testid="end-early">
          <SkipForward aria-hidden className="size-[1em]" /> {props.endLabel}
        </button>
      )}
      <button type="button" className={btn} onClick={props.onHostMenu} title="Opens on your own screen, not the projector" data-testid="open-host-menu">
        <KeyRound aria-hidden className="size-[1em]" /> Host menu
      </button>
      <button type="button" className={btn} onClick={props.onClose} data-testid="host-close">
        <Trash2 aria-hidden className="size-[1em]" /> Close
      </button>
      <Link href="/" className={btn} data-testid="home">
        <House aria-hidden className="size-[1em]" /> Home
      </Link>
    </nav>
  );
}

function ProjectorMessage({ status }: { status: Status }) {
  const text: Record<string, [string, string]> = {
    "no-key": ["This screen needs the host key", "Open the backup link from your host menu on this device."],
    forbidden: ["This host key doesn't match", "Open the backup link from your host menu on this device."],
    ended: ["This session has ended", "All of its data has been deleted."],
    deleted: ["Session closed and deleted", "Everything from this session is gone."],
  };
  const [title, sub] = text[status] ?? ["", ""];
  return (
    <ThemeRoot theme="day" className="grid place-items-center p-8 text-center">
      <div className="space-y-3">
        <h1 className="font-heading text-5xl font-bold">{title}</h1>
        <p className="text-2xl text-fg-muted">{sub}</p>
        <Link href="/" className="inline-block pt-4 text-xl font-semibold text-accent-text underline">
          Back to home
        </Link>
      </div>
    </ThemeRoot>
  );
}
