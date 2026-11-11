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
import { Download, ExternalLink, Menu, Pause, Play, SkipForward, Trash2, X, RotateCcw } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import {
  BelowKNotice,
  JoinedCounter,
  NoiseNote,
  PrimaryButton,
  QRPanel,
  SecondaryButton,
  TagChip,
  ThemeRoot,
  TimerRing,
  TrustLine,
  WeatherHero,
  formatClock,
} from "@/components/ui";
import { BreakdownCard, ClassVoiceSection, LiveBoard, PresenterHandOff } from "@/components/host";
import { SealedBoard } from "@/components/sealed";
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

  async function act(action: "pause" | "resume" | "end" | "next", label?: string) {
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
      canPause={r.phase === "writing" && localPhase === "writing" && !view.sealed}
      canEnd={r.phase === "writing" || (r.phase === "live" && !view.live?.ended && !view.gate?.ended)}
      endLabel={view.settings.mode === "live" ? "End live session" : view.sealed ? "Stop collecting" : "End round early"}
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
            <TrustLine large />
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
                ? "Small class: only points made by several students are shown, to protect anonymity."
                : `Small class: to protect anonymity, only points made by at least ${view.settings.kc} students are shown, and none came up this round. If your class agrees, tick “Always show individual comments” when you start your next session.`}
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

  if (view.settings.mode === "presentations" && r.phase === "released") {
    return (
      <ThemeRoot theme="day">
        <PresenterHandOff view={view} busy={busy} onNext={(label) => act("next", label)} corner={corner} />
      </ThemeRoot>
    );
  }

  if (view.sealed) {
    const sealedJoinUrl = `${typeof window === "undefined" ? "" : window.location.origin}/j/${view.joinCode}`;
    return (
      <ThemeRoot theme="day">
        <SealedBoard view={view} joinUrl={sealedJoinUrl} corner={corner} />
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

  if (view.live) {
    const liveJoinUrl = `${typeof window === "undefined" ? "" : window.location.origin}/j/${view.joinCode}`;
    return (
      <ThemeRoot theme="day">
        <LiveBoard view={view} now={now} joinUrl={liveJoinUrl} corner={corner} />
      </ThemeRoot>
    );
  }

  if (r.phase === "below_k") {
    return (
      <ThemeRoot theme="day">
        <main className="space-y-8 px-10 py-8">
          <div className="flex items-center justify-between">
            <TrustLine large />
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
      <main className="grid min-h-dvh grid-cols-1 gap-8 p-8 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]" data-testid="projector">
        <QRPanel url={joinUrl} code={view.joinCode} />
        <section className="flex flex-col justify-between gap-8">
          <div className="flex items-start justify-between gap-4">
            <p className="text-2xl font-semibold text-fg-muted">{r.label ? `Feedback for ${r.label}` : `Round ${r.n}`}</p>
            {corner}
          </div>
          <h1 className="font-heading text-[64px] font-bold leading-tight">{view.settings.mode === "presentations" ? "Rate the presentation" : (view.settings.prompt ?? "What's on your mind?")}</h1>
          <div className="flex flex-wrap items-center gap-10">
            {localPhase === "writing" ? (
              <TimerRing remainingMs={writingLeft} totalMs={total} size="projector" paused={r.paused} />
            ) : localPhase === "closing" ? (
              <div className="space-y-2" data-testid="closing">
                <p className="font-heading text-[64px] font-bold leading-tight">Time&apos;s up</p>
                <p className="text-[32px]">Everyone: tap &ldquo;I&apos;m done&rdquo; on your phone.</p>
                <p className="text-[32px] tabular text-fg-muted">{formatClock(r.closingEndsAt - now)}</p>
              </div>
            ) : (
              <p className="font-heading text-[64px] font-bold" data-testid="mixing">
                Mixing…
              </p>
            )}
            <JoinedCounter joined={view.joined} large />
          </div>
          <div className="space-y-3">
            <TrustLine large />
            {offline && <p className="text-xl text-fg-muted">Offline. Retrying…</p>}
            {error && <p role="alert" className="text-xl text-tag-concern">{error}</p>}
          </div>
        </section>
      </main>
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
  const item = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-raised disabled:opacity-50";
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={props.open ? "Close host controls" : "Host controls"}
        aria-expanded={props.open}
        onClick={() => props.setOpen(!props.open)}
        className="grid size-12 place-items-center rounded-full border border-line bg-surface text-fg-muted hover:text-fg"
        data-testid="host-controls"
      >
        {props.open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
      </button>
      {props.open && (
        <div className="absolute right-0 top-14 z-30 w-72 rounded-[var(--radius-card)] border border-line bg-surface p-2 elevated" role="menu">
          {props.canPause && (
            <button role="menuitem" className={item} onClick={props.onPause} disabled={props.busy}>
              {props.paused ? <Play aria-hidden className="size-4" /> : <Pause aria-hidden className="size-4" />}
              {props.paused ? "Resume" : "Pause"}
            </button>
          )}
          {props.canEnd && (
            <button role="menuitem" className={item} onClick={props.onEnd} disabled={props.busy} data-testid="end-early">
              <SkipForward aria-hidden className="size-4" /> {props.endLabel}
            </button>
          )}
          <button role="menuitem" className={item} onClick={props.onHostMenu}>
            <ExternalLink aria-hidden className="size-4" /> Host menu (opens off-screen)
          </button>
          <button role="menuitem" className={item} onClick={props.onClose}>
            <Trash2 aria-hidden className="size-4" /> Close &amp; delete now
          </button>
        </div>
      )}
    </div>
  );
}

function ProjectorMessage({ status }: { status: Status }) {
  const text: Record<string, [string, string]> = {
    "no-key": ["This screen needs the host key.", "Open the backup link from your host menu on this device."],
    forbidden: ["This host key doesn't match.", "Open the backup link from your host menu on this device."],
    ended: ["This session has ended.", "All of its data has been deleted."],
    deleted: ["Session closed and deleted.", "Everything from this session is gone."],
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
