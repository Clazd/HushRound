"use client";

/** Student pieces: S6 co-sign, S8 rubric, the F14 context question. */
import { useState } from "react";
import { Star } from "lucide-react";
import { CoSignToggle, TagChip, formatClock } from "@/components/ui";
import { api } from "@/lib/client/api";
import type { StudentView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";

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
