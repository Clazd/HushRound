"use client";

/** F20 Section compare pieces: topic picker and result. */
import { Check } from "lucide-react";
import { PSI_MAX_ITEMS } from "@/lib/crypto/psi";
import type { CompareOutcome } from "@/lib/client/compare";

export function TopicPicker({ topics, chosen, onChange }: { topics: string[]; chosen: string[]; onChange: (c: string[]) => void }) {
  const full = chosen.length >= PSI_MAX_ITEMS;
  return (
    <fieldset>
      <legend className="mb-1 font-heading text-lg font-semibold">Topics your section struggled with</legend>
      <p className="mb-3 text-sm text-fg-muted">
        At most {PSI_MAX_ITEMS}. {chosen.length} of {PSI_MAX_ITEMS} chosen. Your choices never leave this device in readable form.
      </p>
      <div className="flex flex-wrap gap-2" data-testid="topic-picker">
        {topics.map((t) => {
          const on = chosen.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              disabled={!on && full}
              onClick={() => onChange(on ? chosen.filter((c) => c !== t) : [...chosen, t])}
              className={`inline-flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm disabled:opacity-40 ${
                on ? "border-accent bg-accent text-on-accent" : "border-line-strong"
              }`}
            >
              {on && <Check aria-hidden className="size-4" />}
              {t}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function CompareResult({ outcome }: { outcome: CompareOutcome }) {
  return (
    <section className="space-y-3 rounded-[var(--radius-card)] bg-surface p-6 elevated" data-testid="compare-result">
      {outcome.items === null ? (
        <>
          <p className="text-fg-muted">Topics both sections struggled with</p>
          <p className="font-heading text-5xl font-bold" data-testid="compare-count">
            {outcome.count === 0 ? "None in common" : `${outcome.count} in common`}
          </p>
          <p className="text-sm text-fg-muted">Count-only mode: neither of you learns which topics they are.</p>
        </>
      ) : outcome.items.length === 0 ? (
        <p className="font-heading text-3xl font-bold" data-testid="compare-none">
          No topic in common.
        </p>
      ) : (
        <>
          <p className="text-fg-muted">Both sections struggled with</p>
          <ul className="flex flex-wrap gap-2" data-testid="compare-items">
            {outcome.items.map((t) => (
              <li key={t} className="rounded-full bg-raised px-4 py-2 font-heading text-xl font-semibold">
                {t}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-sm text-fg-muted">
        Nothing else was revealed: not the other section&apos;s other topics, and HushRound saw only random-looking points.
      </p>
    </section>
  );
}
