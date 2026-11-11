"use client";

/** Phase 2 student pieces: S6 co-sign, S7 live signals, S8 rubric, the F14 context question. */
import { useCallback, useEffect, useRef, useState } from "react";
import { CloudFog, Gauge, Star } from "lucide-react";
import { CoSignToggle, HomeLink, TagChip, formatClock } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { StudentView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";
import { randomInt } from "@/lib/crypto/random";
import { randomizedResponse } from "@/lib/privacy/rr";
import { pubFromHex } from "@/lib/crypto/ecies";
import { sealForB, splitShare } from "@/lib/crypto/shares";

type Headers = () => Record<string, string>;

// ---------------------------------------------------------------- S6 co-sign

export function CoSign({ id, view, headers, now }: { id: string; view: StudentView; headers: Headers; now: number }) {
  const cs = view.cosign!;
  const [mine, setMine] = useState<number[]>(cs.mine);
  const [error, setError] = useState<string | null>(null);
  const open = cs.open && now < cs.endsAt;

  async function toggle(index: number) {
    const on = !mine.includes(index);
    const res = await api<{ mine: number[] }>(`/api/sessions/${id}/cosign`, {
      method: "POST",
      headers: headers(),
      body: { round: view.round.n, index, on },
    });
    if (res.ok) {
      setMine(res.data.mine);
      setError(null);
    } else setError(res.error);
  }

  return (
    <section className="space-y-4" data-testid="s6">
      <h1 className="font-heading text-2xl font-bold">Do you agree?</h1>
      <p className="text-fg-muted">
        {open
          ? `Tap "I agree" on up to ${CONFIG.cosignMax} statements. ${formatClock(cs.endsAt - now)} left.`
          : "Voting is closed. Results are on the big screen."}
      </p>
      <ul className="space-y-3">
        {cs.statements.map((s, i) => (
          <li key={i} className="space-y-3 rounded-[var(--radius-card)] bg-surface p-4">
            <p className="font-heading text-lg font-semibold">{s.statement}</p>
            <TagChip tag={s.tag} />
            {open && <CoSignToggle on={mine.includes(i)} onToggle={() => toggle(i)} used={mine.length} max={CONFIG.cosignMax} />}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-tag-concern">
          {error}
        </p>
      )}
      <p className="text-xs text-fg-muted">Agreement counts include random noise and appear only after this window closes.</p>
    </section>
  );
}

// ---------------------------------------------------------------- S7 live signals

type Signal = "lost" | "fast";

export function LiveSignals({ id, view, headers, now, onRefresh }: { id: string; view: StudentView; headers: Headers; now: number; onRefresh: () => void }) {
  const live = view.live!;
  const [sentWindow, setSentWindow] = useState(0); // window in which this phone tapped / reported
  const [error, setError] = useState<string | null>(null);
  // Local DP: the choice stays on the phone until the randomized report goes out.
  const choice = useRef<Signal | null>(null);
  const [chosen, setChosen] = useState<Signal | null>(null);
  const reportAt = useRef<{ window: number; at: number } | null>(null);
  const ldp = live.ldpEpsilon;
  const shares = live.serverBKey;
  // Local DP and the two-server modes keep the tap on the phone until the window's report.
  const reportMode = ldp !== null || shares !== null;
  const tapped = live.tapped || sentWindow === live.windowId;

  const sendReport = useCallback(async () => {
    if (!reportMode) return;
    let body: Record<string, unknown>;
    if (shares !== null) {
      // F18: split each bit into two random shares; Server B's half is encrypted to Server B.
      const bPub = pubFromHex(shares);
      if (!bPub) return;
      const [lostA, lostB] = splitShare(choice.current === "lost" ? 1 : 0);
      const [fastA, fastB] = splitShare(choice.current === "fast" ? 1 : 0);
      body = { windowId: live.windowId, a: [lostA, fastA], b: sealForB(bPub, id, live.windowId, [lostB, fastB]) };
    } else {
      // Randomized response on the phone: the server never sees the true answer (F11).
      body = { windowId: live.windowId, bits: [randomizedResponse(choice.current === "lost", ldp!) ? 1 : 0, randomizedResponse(choice.current === "fast", ldp!) ? 1 : 0] };
    }
    choice.current = null;
    setChosen(null);
    await api(`/api/sessions/${id}/live`, { method: "POST", headers: headers(), body });
    setSentWindow(live.windowId);
  }, [id, headers, ldp, shares, reportMode, live.windowId]);

  // In these modes EVERY phone reports once per window, at a random moment, tapped or not.
  useEffect(() => {
    if (!reportMode || live.finished || live.tapped) return;
    if (reportAt.current?.window !== live.windowId) {
      const span = live.intervalSec * 1000;
      reportAt.current = { window: live.windowId, at: live.windowStartedAt + span * 0.3 + randomInt(Math.floor(span * 0.5)) };
    }
    if (sentWindow !== live.windowId && now >= reportAt.current.at) void sendReport();
  }, [reportMode, live, now, sentWindow, sendReport]);

  async function tap(signal: Signal) {
    setError(null);
    if (reportMode) {
      choice.current = signal;
      setChosen(signal);
      return;
    }
    const res = await api(`/api/sessions/${id}/live`, { method: "POST", headers: headers(), body: { signal } });
    if (res.ok) {
      setSentWindow(live.windowId);
      onRefresh();
    } else setError(res.error);
  }

  if (live.finished) {
    return (
      <section className="space-y-3 text-center" data-testid="live-finished">
        <h1 className="font-heading text-3xl font-bold">Updates have finished</h1>
        <p className="text-fg-muted">Thanks for your signals.</p>
        <HomeLink className="mt-4" />
      </section>
    );
  }

  const waiting = reportMode ? chosen !== null : tapped;
  const disabled = reportMode ? false : tapped;
  const button = "flex min-h-40 w-full flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border-2 font-heading text-3xl font-bold transition-colors disabled:opacity-50";
  return (
    <section className="space-y-5" data-testid="s7">
      <h1 className="font-heading text-2xl font-bold">How is it going?</h1>
      <button type="button" className={`${button} ${chosen === "lost" ? "border-accent bg-raised" : "border-line-strong bg-surface"}`} onClick={() => tap("lost")} disabled={disabled} data-testid="tap-lost">
        <CloudFog aria-hidden className="size-10 text-tag-confusion" />
        I&apos;m lost
      </button>
      <button type="button" className={`${button} ${chosen === "fast" ? "border-accent bg-raised" : "border-line-strong bg-surface"}`} onClick={() => tap("fast")} disabled={disabled} data-testid="tap-fast">
        <Gauge aria-hidden className="size-10 text-tag-concern" />
        Too fast
      </button>
      <p className="min-h-6 text-center text-fg-muted" role="status" data-testid="live-status">
        {waiting ? "Counted in the next update." : "One tap per update. Taps are mixed with others before they show."}
      </p>
      {ldp !== null && <p className="text-center text-xs text-fg-muted">Large class: your phone scrambles its answer before sending, so not even HushRound sees your real tap.</p>}
      {shares !== null && (
        <p className="text-center text-xs text-fg-muted" data-testid="two-server-note">
          Two-server demo: your phone splits each tap into two random numbers, one for each server. Neither server alone can tell
          whether you tapped.
        </p>
      )}
      {error && (
        <p role="alert" className="text-center text-tag-concern">
          {error}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- S8 rubric

const RUBRIC_LABELS: Record<string, string> = {
  clarity: "Clarity",
  content: "Content",
  slides: "Slides",
  delivery: "Delivery",
  teaching: "Teaching",
  materials: "Materials",
  pace: "Pace",
  overall: "Overall",
};

export function Rubric({
  ratings,
  onChange,
  criteria = CONFIG.rubric,
}: {
  ratings: (number | null)[];
  onChange: (r: (number | null)[]) => void;
  criteria?: readonly string[];
}) {
  return (
    <div className="space-y-4" data-testid="rubric">
      {criteria.map((name, i) => (
        <fieldset key={name}>
          <legend className="mb-1 font-medium">{RUBRIC_LABELS[name]}</legend>
          <div className="flex gap-2" role="radiogroup" aria-label={RUBRIC_LABELS[name]}>
            {[1, 2, 3, 4, 5].map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={ratings[i] === v}
                aria-label={`${v} of 5`}
                onClick={() => onChange(ratings.map((r, j) => (j === i ? v : r)))}
                className={`grid min-h-12 flex-1 place-items-center rounded-[var(--radius-input)] border font-heading text-lg font-semibold ${
                  ratings[i] === v ? "border-accent bg-accent text-on-accent" : "border-line-strong bg-raised"
                }`}
                data-testid={`rate-${name}-${v}`}
              >
                <span className="flex items-center gap-1">
                  {v}
                  <Star aria-hidden className="size-4" />
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- F14 context question

export function ContextQuestion({ context, value, onChange }: { context: NonNullable<StudentView["context"]>; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <fieldset className="rounded-[var(--radius-card)] bg-surface p-4" data-testid="context-question">
      <legend className="sr-only">{context.question}</legend>
      <p className="mb-1 font-medium">{context.question}</p>
      <p className="mb-3 text-xs text-fg-muted">Optional. Only used for a group summary; never shown next to your comment.</p>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {context.options.map((o, i) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === i}
            onClick={() => onChange(value === i ? null : i)}
            className={`min-h-11 rounded-full border px-4 ${value === i ? "border-accent bg-accent text-on-accent" : "border-line-strong"}`}
          >
            {o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
